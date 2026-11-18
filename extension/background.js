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
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

async function pending(tabId, top) {
  const key = `apply:${tabId}`;
  const { [key]: entry } = await chrome.storage.session.get(key);
  // Only the site the job was opened on, so wandering off elsewhere in the tab fills nothing.
  if (!entry || Date.now() - entry.at > TTL || site(top) !== entry.site) return null;
  return entry.id;
}

async function job(id) {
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
  return { fields: data.fields, coverLetter: app.coverLetter, answers: app.answers, resume, title: app.title, company: app.company };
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
  const id = await pending(tabId, msg.top);
  if (!id) return null;
  if (msg.type === "answer") return { answer: await answer(id, msg.question) };
  return job(id);
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  handle(msg, sender).then(reply, (err) => reply({ error: err.message }));
  return true; // reply comes later
});

chrome.tabs.onRemoved.addListener((tabId) => chrome.storage.session.remove(`apply:${tabId}`));
