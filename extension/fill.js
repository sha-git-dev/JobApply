/**
 * JobApply form filler. Runs inside an application page, either when you click
 * "Fill this page" or when you opened the job with JobApply's Apply button.
 * It fills empty text fields, dropdowns, the cover letter box, the resume
 * upload and open questions. It never clicks submit, never touches passwords,
 * and never overwrites what's already there.
 */
(() => {
  // Checked in order; the first rule whose pattern matches a field's label wins.
  const RULES = [
    { key: "email", test: /e-?mail/i, type: "email" },
    { key: "phone", test: /phone|mobile|telephone|\btel\b/i, type: "tel" },
    { key: "linkedin", test: /linkedin/i },
    { key: "github", test: /github/i },
    { key: "firstName", test: /first[\s_-]?name|given[\s_-]?name|\bfname\b|preferred name/i },
    { key: "lastName", test: /last[\s_-]?name|family[\s_-]?name|surname|\blname\b/i },
    { key: "currentCompany", test: /current[\s_-]?(company|employer)|company[\s_-]?name|\bemployer\b|\borganization\b/i },
    { key: "currentTitle", test: /current[\s_-]?(title|role|position)|job[\s_-]?title|\btitle\b/i },
    { key: "school", test: /school|university|college|institution/i },
    { key: "degree", test: /\bdegree\b/i },
    { key: "coverLetter", test: /cover[\s_-]?letter/i },
    { key: "yearsExperience", test: /years?.{0,20}experience|experience.{0,12}years/i },
    { key: "salaryExpectation", test: /salary|compensation|desired pay|pay expectation/i },
    { key: "noticePeriod", test: /notice period|start date|when can you start|availability/i },
    { key: "requiresSponsorship", test: /sponsor/i },
    { key: "workAuthorization", test: /authori[sz]|right to work|eligib\w* to work|work permit|visa status/i },
    { key: "portfolio", test: /portfolio|website|personal (site|url)|\burl\b/i },
    { key: "city", test: /\bcity\b/i },
    { key: "location", test: /location|address|where are you (based|located)/i },
    { key: "fullName", test: /full[\s_-]?name|legal name|your name|^\s*name\b|\bname\s*\*?\s*$/i },
  ];

  const AUTOCOMPLETE = {
    "given-name": "firstName",
    "family-name": "lastName",
    name: "fullName",
    email: "email",
    tel: "phone",
    "organization-title": "currentTitle",
    organization: "currentCompany",
    "address-level2": "city",
    url: "portfolio",
  };

  function labelFor(el, withIds = true) {
    const parts = [];
    if (el.labels) for (const l of el.labels) parts.push(l.textContent);
    const labelledBy = el.getAttribute("aria-labelledby");
    if (labelledBy) for (const id of labelledBy.split(/\s+/)) parts.push(document.getElementById(id)?.textContent);
    parts.push(el.getAttribute("aria-label"), el.placeholder);
    if (!parts.some((p) => p && p.trim())) {
      // No proper label: look for text in the field's wrapper.
      const wrapper = el.closest("label, .field, .form-group, .application-question, [class*='field'], [class*='question'], li, div");
      if (wrapper && wrapper.textContent.length < 200) parts.push(wrapper.textContent);
    }
    if (withIds) parts.push(el.name, el.id);
    return parts.filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
  }
  window.__jobApplyLabel = labelFor; // ats.js names the fields it finds empty

  function keyFor(el) {
    const auto = (el.getAttribute("autocomplete") || "").toLowerCase().split(/\s+/).pop();
    if (AUTOCOMPLETE[auto]) return AUTOCOMPLETE[auto];
    const label = labelFor(el);
    if (!label) return null;
    for (const rule of RULES) {
      if (rule.type && el.type === rule.type) return rule.key;
      if (rule.test.test(label)) return rule.key;
    }
    return null;
  }

  // Frameworks like React ignore plain `el.value = x`; go through the native setter and fire real events.
  function setValue(el, value) {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value").set.call(el, value);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    el.dispatchEvent(new Event("blur", { bubbles: true }));
  }

  function chooseOption(select, key, value) {
    const options = [...select.options].filter((o) => o.value !== "");
    const wanted = String(value).trim().toLowerCase();
    if (!wanted) return false;
    let pick = null;
    if (key === "requiresSponsorship") {
      // Only answer a plain yes/no dropdown.
      pick = options.find((o) => new RegExp(`^\\s*${wanted}\\b`, "i").test(o.textContent));
    } else {
      pick = options.find((o) => o.textContent.trim().toLowerCase() === wanted) || options.find((o) => o.textContent.toLowerCase().includes(wanted));
    }
    if (!pick) return false;
    setValue(select, pick.value);
    return true;
  }

  const visible = (el) => {
    const rect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    return rect.width > 0 && rect.height > 0 && style.visibility !== "hidden" && style.display !== "none";
  };

  const mark = (el) => {
    el.style.outline = "2px solid #1d5c4c";
    el.style.outlineOffset = "1px";
  };

  // Put the resume file into an upload field, the way a drag-and-drop would.
  function attachResume(el, resume) {
    if (el.files?.length || !/resume|\bcv\b|curriculum/i.test(labelFor(el)) || /cover/i.test(labelFor(el))) return false;
    const bytes = Uint8Array.from(atob(resume.data), (c) => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], resume.name, { type: resume.type }));
    el.files = transfer.files;
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }

  const norm = (q) => q.replace(/[*\s]+/g, " ").trim().toLowerCase();

  /**
   * extra (from the Apply button): { resume: {name, type, data(base64)}, answers: [{question, answer}] }.
   * Returns the open questions it found no answer for, so the caller can ask the AI and fill again.
   */
  window.__jobApplyFill = function (fields, coverLetter, extra = {}) {
    const values = { ...fields, coverLetter: coverLetter || "" };
    const answers = new Map((extra.answers || []).map((a) => [norm(a.question), a.answer]));
    const filled = [];
    const skipped = [];
    const questions = [];
    let resumeDone = false;
    const SKIP_TYPES = new Set(["hidden", "password", "file", "checkbox", "radio", "submit", "button", "image", "reset", "range", "color", "date"]);

    for (const el of document.querySelectorAll("input, textarea, select")) {
      if (el.disabled || el.readOnly) continue;
      // Upload fields are often hidden behind a styled button, so they skip the visibility check.
      if (el.type === "file" && extra.resume && !resumeDone) {
        if (attachResume(el, extra.resume)) {
          resumeDone = true;
          mark(el.closest("label, [class*='upload'], [class*='drop'], div") || el);
          filled.push(`Resume (${extra.resume.name})`);
        }
        continue;
      }
      if (!visible(el)) continue;
      if (el instanceof HTMLInputElement && SKIP_TYPES.has(el.type)) continue;
      const key = keyFor(el);
      if (!key) {
        // An open question the profile can't answer: a text box, or a one-line field that asks something.
        const question = labelFor(el, false);
        const open = el instanceof HTMLTextAreaElement || (el instanceof HTMLInputElement && /\?/.test(question));
        if (!open || el.value.trim() || question.length < 8 || question.length > 500) continue;
        const answer = answers.get(norm(question));
        if (answer) {
          setValue(el, answer);
          mark(el);
          filled.push(question.slice(0, 60));
        } else {
          questions.push(question);
        }
        continue;
      }
      const value = values[key];
      const name = labelFor(el).slice(0, 60);
      if (!value) {
        skipped.push(name);
        continue;
      }
      if (el.value && el.value.trim()) continue; // never overwrite what's already there
      // Long text belongs in a textarea; a one-line field labelled "cover letter" is usually a file picker's caption.
      if (key === "coverLetter" && !(el instanceof HTMLTextAreaElement)) continue;
      const ok = el instanceof HTMLSelectElement ? chooseOption(el, key, value) : (setValue(el, String(value)), true);
      if (!ok) {
        skipped.push(name);
        continue;
      }
      mark(el);
      filled.push(name);
    }
    return { filled, skipped, questions };
  };
})();
