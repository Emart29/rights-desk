import { Desk } from "./js/desk.js";
import { VisitorWords } from "./visitor-words.js";
// Adds, under a chat answer, whatever the model left out: the exact rule, a warning or the contact.
// It compares the answer with the case the page opened in the same turn. The model has no say in it.
export class AnswerCheck {
  static turns = new Map(); // The visitor's message number -> the case opened while answering it, or null.
  static note(file) { const n = AnswerCheck.count(); if (file || !AnswerCheck.turns.has(n)) AnswerCheck.turns.set(n, file); }
  static count(before) {
    const all = [...document.querySelectorAll("#ns-msgs .ns-msg.user")];
    return before ? all.filter((m) => m.compareDocumentPosition(before) & Node.DOCUMENT_POSITION_FOLLOWING).length : all.length;
  }

  /** What an answer is missing from its case. Pure, so it can be tested. */
  static missing(text, file, hasTrueQuote) {
    const said = new Set(AnswerCheck.words(text));
    const covered = (w) => { const need = [...new Set(AnswerCheck.words(w))]; return need.filter((x) => said.has(x)).length >= need.length * 0.5; };
    const r = file.regulator, digits = (s) => String(s || "").replace(/\D/g, "");
    const given = r && ((r.phone && digits(text).includes(digits(r.phone))) || (r.email && text.toLowerCase().includes(r.email.toLowerCase())));
    // Some rules are written as bare orders to the company. A model may pass them on as orders to the visitor.
    const swapped = file.visitorNextStep && /\b(you (must|need to|should|have to|will need to)|please)\b[^.]{0,60}\b(acknowledge (the|your|this|a)|generate (a|the|your))\b|(^|[.!?:]\s+)(generate a unique|acknowledge (the|your|complaints))\b/i.test(text);
    const company = file.problem.sector === "telecom" ? "network" : "bank";
    return { correction: swapped ? `Correction: the ${company} must acknowledge your complaint and give you the number. You do not have to do that.` : "",
      step: file.visitorNextStep && (swapped || !hasTrueQuote) && !covered(file.visitorNextStep) ? file.visitorNextStep : "", limits: AnswerCheck.limits(text, file), quote: hasTrueQuote ? null : file.rights[0], warnings: file.warnings.filter((w) => !covered(w)), contact: r && !given && (r.phone || r.email) ? r : null };
  }
  /** Time limits the answer did not date. Small models often guess whether one has passed. */
  static limits(text, file) {
    // With no date in the case, any last day in the answer is a guess: a small model once gave a visitor one.
    if (file.deadlines.length && !file.incidentDate && !file.complaintDate && AnswerCheck.namesLastDay(text, file.today)) return ["Do not rely on the last date in this answer. Nobody can work it out yet, because the date is missing. Add it in the form on this page."];
    const plain = file.deadlines.filter((d) => !d.onlyIf && !d.kind), dated = plain.filter((d) => d.due);
    if (!dated.length) return plain.length && /\b(has|have|already) passed\b|\bpassed:|\bstill running\b/i.test(text) ? ["Nobody can say yet whether a time limit has passed, because the date is missing. Add it in the form on this page."] : [];
    const given = (d) => text.includes(d.due) || text.includes(Desk.nice(d.due).replace(/ \d{4}$/, ""));
    return dated.filter((d) => !given(d)).map((d) => `The ${d.limit} counted from ${d.countedFrom === "incident" ? "the day it happened" : "your complaint"} ${d.status === "passed" ? "ended on" : d.status === "ends today" ? "end today," : "end on"} ${Desk.nice(d.due)}.`);
  }

  /** Whether a sentence about a time limit also names a calendar date other than today. */
  static namesLastDay(text, today) {
    return text.split(/(?<=[.!?])\s+|\n+/).some((s) => /\b(last (day|date)|deadline|time limit|until|expires?|ends?|ended|passed|before|by)\b/i.test(s) && new VisitorWords([s.replace(/\b(today|tonight|yesterday|this (morning|afternoon|evening))\b/gi, "")], today).dates().exact.some((d) => d !== today));
  }

  static words(s) { return (s.toLowerCase().match(/[a-z]{5,}/g) || []).map((w) => w.slice(0, 6)); }

  static show = null; // Opens a case on the page. Set by site.js.

  static box(message, text, hasTrueQuote, desk) {
    const turn = AnswerCheck.count(message);
    if (!turn) return null;
    const make = (tag, cls, t) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = t; return n; };
    const looked = AnswerCheck.turns.has(turn), file = AnswerCheck.turns.get(turn);
    if (!file && (!looked || /\bno (official |exact )?rule\b/i.test(text))) {
      // Nothing was looked up, or a rule was missed. A question back to the visitor needs no note.
      const asked = [...document.querySelectorAll("#ns-msgs .ns-msg.user")][turn - 1].textContent;
      const near = desk.closest(asked);
      if (looked && !near) return null;
      if (text.trim().length < 60 && !/police|lawyer|refund|right/i.test(text) || /\?\s*$/.test(text)) return null;
      const box = document.createElement("div"); box.className = "from-rulebook";
      box.append(make("p", "", `${looked ? "This page may have a rule for this." : "No rule was looked up for this answer."} ${near ? "The closest problem on this page is:" : "If your problem is in the list on this page, pick it there for the exact rule."}`));
      if (near) { const go = make("button", "", near.title); go.type = "button"; go.addEventListener("click", () => AnswerCheck.show?.(near.id)); box.append(go); }
      return box;
    }
    if (!file) return null;
    const { correction, step, limits, quote, warnings, contact } = AnswerCheck.missing(text, file, hasTrueQuote);
    if (!correction && !limits.length && !step && !quote && !warnings.length && !contact) return null;
    const box = document.createElement("div"); box.className = "from-rulebook"; box.append(make("strong", "", "Added by this page from the rulebook"));
    if (correction) box.append(make("p", "correction", correction));
    if (quote) { box.append(make("p", "", quote.plain)); box.append(make("span", "rule-words", quote.quote)); const link = make("a", "", `${quote.document}, ${quote.where}`); Object.assign(link, { href: quote.link, target: "_blank", rel: "noopener" }); box.append(link); }
    for (const t of limits) box.append(make("p", "", t));
    if (step) box.append(make("p", "", `Your next step: ${step}`));
    for (const w of warnings) box.append(make("p", "", w));
    if (contact) box.append(make("p", "", `${contact.name}: ${[contact.phone, contact.email].filter(Boolean).join(", ")}`));
    return box;
  }
}
