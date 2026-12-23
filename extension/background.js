/**
 * Remembers which tab is applying to which job (set when you open a job with
 * JobApply's Apply button) and talks to the local JobApply server for the page.
 * Content scripts can't call localhost themselves, so they ask here.
 */
const DEFAULT_BASE = "http://localhost:3000";
const TTL = 2 * 60 * 60 * 1000; // an Apply click is good for two hours in that tab

const base = async () => ((await chrome.storage.local.get("base")).base || DEFAULT_BASE).replace(/\/+$/, "");
// shortcut: "same site" is the last two labels of the host, wrong for e.g. example.co.uk; fine for job boards.
const site = (host) => host.split(".").slice(-2).join(".");

function toBase64(buffer) {
  let s = "";
  const bytes = new Uint8Array(buffer);
  // Process in 32 KiB chunks to avoid call-stack argument limits when spreading.
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function pending(tabId, top) {
  const key = `apply:${tabId}`;
  const { [key]: entry } = await chrome.storage.session.get(key);
  // Only the site the job was opened on, so wandering off elsewhere in the tab fills nothing.
  if (!entry || Date.now() - entry.at > TTL || site(top) !== entry.site) return null;
  return entry;
}

// Fetch autofill profile fields, the matching application, and optional resume PDF for a tab.
async function job({ id, run }) {
  const root = await base();
  const res = await fetch(`${root}/api/autofill`);
  if (!res.ok) throw new Error(`JobApply answered ${res.status}`);
  const data = await res.json();
  const app = data.applications.find((a) => a.id === id);
  if (!app) return null;
  const file = await fetch(`${root}/api/resume`);
  const resume = file.ok
    ? { name: decodeURIComponent(file.headers.get("x-file-name") || "resume.pdf"), type: file.headers.get("content-type") || "", data: toBase64(await file.arrayBuffer()) }
    : null;
  return { fields: data.fields, coverLetter: app.coverLetter, answers: app.answers, resume, title: app.title, company: app.company, run: Boolean(run) };
}

async function answer(id, question) {
  const res = await fetch(`${await base()}/api/applications/${id}/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind: "answer", question }),
  });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `JobApply answered ${res.status}`);
  return data.answers.at(-1)?.answer || "";
}

async function handle(msg, sender) {
  const tabId = sender.tab?.id;
  if (tabId === undefined) return null;
  if (msg.type === "start") {
    await chrome.storage.session.set({ [`apply:${tabId}`]: { id: msg.id, site: site(msg.top), at: Date.now() } });
  }
  if (msg.type === "report") {
    const { run } = await chrome.storage.session.get("run");
    if (run?.tabId === tabId) await finish(run, { state: msg.state, reason: msg.reason, ats: msg.ats });
    return { ok: true };
  }
  const entry = await pending(tabId, msg.top);
  if (!entry) return null;
  if (msg.type === "answer") return { answer: await answer(entry.id, msg.question) };
  return job(entry);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, (err) => reply({ error: err.message }));
  return true; // reply comes later
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`apply:${tabId}`));

// ---- Unattended runs --------------------------------------------------------
// Once a minute: if nothing is running, ask JobApply for the next queued job and
// open it. The page fills itself (auto.js) and reports back, or the run times out.
const RUN_TIMEOUT = 5 * 60 * 1000; // filling plus a few slow AI answers fits well inside this

async function post(path, payload = {}) {
  const res = await fetch(`${await base()}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error || `JobApply answered ${res.status}`);
  return data;
}

async function finish(run, result) {
  await chrome.storage.session.remove(["run", `apply:${run.tabId}`]); // first, so a second report is ignored
  let shot = "";
  try {
    const tab = await chrome.tabs.update(run.tabId, { active: true });
    shot = await chrome.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 60 });
  } catch {
    // Tab closed or window minimized: log without a screenshot.
  }
  try {
    await post(`/api/runs/${run.id}`, { ...result, shot });
  } finally {
    // Always close the run tab after reporting, even if posting the result fails.
    chrome.tabs.remove(run.tabId).catch(() => {});
  }
}

async function tick() {
  const { run } = await chrome.storage.session.get("run");
  if (run) {
    if (Date.now() - run.at < RUN_TIMEOUT) return;
    return finish(run, { state: "failed", ats: "", reason: `No supported application form reported within ${RUN_TIMEOUT / 60000} minutes on ${run.host}.` });
  }
  const { job } = await post("/api/runs/next");
  if (!job) return;
  let host = "";
  try {
    host = new URL(job.url).hostname;
  } catch {
    return post(`/api/runs/${job.id}`, { state: "failed", ats: "", reason: "The job has no usable apply link.", shot: "" });
  }
  // Register the tab before the page loads, so the page finds its job on first look.
  const tab = await chrome.tabs.create({ url: "about:blank", active: true });
  const at = Date.now();
  await chrome.storage.session.set({ run: { tabId: tab.id, id: job.id, host, at }, [`apply:${tab.id}`]: { id: job.id, site: site(host), at, run: true } });
  await chrome.tabs.update(tab.id, { url: job.url });
}

chrome.alarms.create("runs", { periodInMinutes: 1 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "runs") tick().catch((err) => console.warn("JobApply run:", err.message));
});
