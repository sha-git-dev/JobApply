/**
 * Runs on every page but does nothing unless this tab was opened with
 * JobApply's Apply button (the link carries #jobapply=<id>) or by an unattended
 * run. Then it fills the form, attaches the resume, asks the AI for open
 * questions, and shows a note. In a run it then reports how far it got.
 * It never presses submit.
 */
(async () => {
  const MAX_QUESTIONS = 8;
  const origins = location.ancestorOrigins;
  const top = new URL(origins?.length ? origins[origins.length - 1] : location.origin).hostname;
  const tag = window === window.top && location.hash.match(/jobapply=([\w-]+)/);
  if (tag) history.replaceState(null, "", location.href.replace(/#jobapply=[\w-]+$/, ""));

  const ask = (msg) => chrome.runtime.sendMessage({ ...msg, top }).catch(() => null);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let job = await ask(tag ? { type: "start", id: tag[1] } : { type: "pending" });
  if (!job) {
    if (window === window.top) return;
    // An embedded form (Greenhouse, for one) can load before the page has registered the Apply click.
    await sleep(1500);
    job = await ask({ type: "pending" });
  }
  if (!job || job.error) {
    if (job?.error) console.warn("JobApply:", job.error);
    return;
  }
  // An unattended run starts on the posting; some systems keep the form on another page.
  const formUrl = job.run && window.__jobApplyAts.open();
  if (formUrl) {
    location.href = formUrl;
    return;
  }

  const filled = new Set();
  const skipped = new Set();
  const asked = new Set();
  let note = null;
  let aiFailed = "";

  function show() {
    if (!filled.size) return;
    note ??= Object.assign(document.createElement("div"), { role: "status" });
    note.style.cssText =
      "position:fixed;z-index:2147483647;right:16px;bottom:16px;max-width:340px;padding:12px 14px;border-radius:10px;" +
      "background:#1d5c4c;color:#fff;font:14px/1.45 system-ui,sans-serif;box-shadow:0 6px 24px rgba(0,0,0,.25)";
    const left = [...skipped].slice(0, 4).join("; ");
    note.textContent =
      `JobApply filled ${filled.size} field${filled.size === 1 ? "" : "s"} for ${job.title} (outlined in green). ` +
      "Check everything, then press submit yourself." +
      (left ? ` Left for you: ${left}.` : "") +
      (aiFailed ? ` Open questions weren't answered: ${aiFailed}` : "");
    if (!note.isConnected) document.body.append(note);
  }

  // Forms often render late or step by step, so keep filling for a while. Filling only touches empty fields.
  for (let round = 0; round < 15; round++) {
    const result = window.__jobApplyFill(job.fields, job.coverLetter, { resume: job.resume, answers: job.answers });
    result.filled.forEach((f) => filled.add(f));
    result.skipped.forEach((s) => skipped.add(s));
    for (const question of result.questions) {
      if (aiFailed || asked.has(question) || asked.size >= MAX_QUESTIONS) continue;
      asked.add(question);
      const reply = await ask({ type: "answer", question });
      if (!reply || reply.error) aiFailed = reply?.error || "JobApply isn't reachable.";
      else job.answers.push({ question, answer: reply.answer });
    }
    if (result.questions.some((q) => job.answers.some((a) => a.question === q))) continue; // fill the new answers now
    show();
    await sleep(2000);
  }
  if (job.run) {
    const result = window.__jobApplyAts.check();
    if (result) await ask({ type: "report", ...result });
  }
})();
