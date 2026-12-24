/**
 * Knows the application systems (ATS) JobApply can run unattended. During a
 * run, `open()` moves from a posting to its form, and `check()` decides how
 * far the filled form got: ready to submit, needs you, or failed, and why.
 * It never presses submit.
 */
(() => {
  const host = location.hostname;
  const path = location.pathname;
  // `form` is where the application form lives when the posting page doesn't hold it.
  const DRIVERS = [
    { name: "greenhouse", match: /(^|\.)greenhouse\.io$/ },
    { name: "lever", match: /(^|\.)lever\.co$/, form: (p) => (/\/apply\/?$/.test(p) ? null : p.replace(/\/?$/, "/apply")) },
    { name: "ashby", match: /^jobs\.ashbyhq\.com$/, form: (p) => (/\/application\/?$/.test(p) ? null : p.replace(/\/?$/, "/application")) },
    // JobApply's own stand-in form, so the whole loop can be tried without a real employer.
    { name: "test", match: /^(localhost|127\.0\.0\.1)$/, only: /^\/autofill-test\.html$/ },
  ];
  const driver = DRIVERS.find((d) => d.match.test(host) && (!d.only || d.only.test(path)));

  // True when the element has a non-zero layout box and isn't CSS-hidden.
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
  };
  const label = (el) => (window.__jobApplyLabel?.(el, false) || el.name || el.id || el.type).slice(0, 60);

  function botWall() {
    if (/just a moment|attention required|access denied|are you a (robot|human)/i.test(document.title)) return `bot check page ("${document.title}")`;
    for (const f of document.querySelectorAll("iframe[src]")) {
      const kind = f.src.match(/recaptcha|hcaptcha|turnstile|challenges\.cloudflare|captcha-delivery|arkoselabs|funcaptcha/i)?.[0];
      // An invisible check only scores you at submit; a visible one wants a person now.
      if (kind && visible(f) && !/size=invisible/.test(f.src) && f.getBoundingClientRect().height > 70) return `CAPTCHA on the form (${kind})`;
    }
    return "";
  }

  const invisibleCheck = () =>
    [...document.querySelectorAll("iframe[src], script[src]")].map((e) => e.src.match(/recaptcha|hcaptcha|turnstile/i)?.[0]).find(Boolean) || "";

  const submitButton = () =>
    [...document.querySelectorAll("button, input[type=submit]")].find((b) => visible(b) && /submit|send application/i.test(b.textContent || b.value));

  /** Required fields still empty, by label. Custom widgets that hide their value can show up here wrongly; the screenshot tells. */
  function missing() {
    const out = [];
    const radios = new Set();
    for (const el of document.querySelectorAll("input, textarea, select")) {
      if (el.disabled || !(el.required || el.getAttribute("aria-required") === "true")) continue;
      if (el.type === "radio") {
        if (radios.has(el.name)) continue;
        radios.add(el.name);
        if (!document.querySelector(`input[type=radio][name="${CSS.escape(el.name)}"]:checked`)) out.push(label(el));
      } else if (el.type === "checkbox") {
        if (!el.checked) out.push(label(el));
      } else if (el.type === "file") {
        if (!el.files?.length) out.push(label(el));
      } else if (el.type !== "hidden" && visible(el) && !el.value.trim()) {
        out.push(label(el));
      }
    }
    return [...new Set(out)];
  }

  window.__jobApplyAts = {
    name: driver?.name || "",
    /** A URL to go to first, or null when this page already has the form. */
    open: () => (driver?.form ? driver.form(path) : null),
    /** null when this frame isn't a supported form (another frame may be). */
    check() {
      if (!driver) return null;
      const ats = driver.name;
      const wall = botWall();
      if (wall) return { ats, state: "needs-you", reason: `Stopped at a ${wall}.` };
      if (!submitButton()) return { ats, state: "failed", reason: "Filled what it could but found no submit button (the form may not have loaded)." };
      const empty = missing();
      if (empty.length) return { ats, state: "needs-you", reason: `Required fields left empty: ${empty.slice(0, 8).join("; ")}.` };
      const check = invisibleCheck();
      return { ats, state: "ready", reason: `Every required field filled; stopped before submit (dry run).${check ? ` Submit is guarded by an invisible ${check} check.` : ""}` };
    },
  };
})();
