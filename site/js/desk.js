// The desk's rules in plain code. The page, the agents and other sites all use this one file,
// so the model never works out a deadline or types a quote from memory.
const DAY = 86400000;
const tidy = (s) => String(s).replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/\s+/g, " ").trim();
const parse = (iso) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return null;
  const d = new Date(`${iso}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso ? d : null;
};
const show = (d) => d.toISOString().slice(0, 10);

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

export class Desk {
  /** A date as people write it, such as 22 December 2026. */
  static nice(iso) {
    const [y, m, d] = iso.split("-").map(Number);
    return `${d} ${MONTHS[m - 1]} ${y}`;
  }

  static HOLIDAYS = "Working days leave out weekends. We do not take out public holidays.";

  constructor(book) {
    this.book = book;
    this.said = new Set(); // Warnings given so far, so the quote check knows them as ours.
    this.sectors = new Map((book.sectors || []).map((s) => [s.id, s]));
    this.docs = new Map(book.documents.map((d) => [d.id, d]));
    this.rules = new Map(book.rules.map((r) => [r.id, r]));
  }

  static async load() {
    const response = await fetch(new URL("../data/rulebook.json", import.meta.url));
    if (!response.ok) throw new Error("The rulebook could not be loaded.");
    return new Desk(await response.json());
  }

  /** Today in Nigeria (UTC+1 all year), so a late-night visitor gets the right date. */
  static today(now = new Date()) {
    return show(new Date(now.getTime() + 3600000));
  }

  problems(sector) {
    return this.book.problems.filter((p) => !sector || p.sector === sector)
      .map(({ id, sector: s, title, ask }) => ({ id, sector: s, title, needs: ask }));
  }

  /** The one problem whose title shares most words with some text, or undefined when none is clearly closest. */
  closest(text) {
    const common = new Set(["the", "and", "but", "for", "was", "has", "not", "they", "them", "than", "that", "this", "what", "with", "over", "more", "some", "someone", "gave", "cost", "told", "ask", "asking", "did", "want", "know", "own", "are", "nothing", "bought", "things", "thing", "one"]);
    const words = (s) => new Set((tidy(s).toLowerCase().match(/[a-z]{3,}/g) || []).filter((w) => !common.has(w)).map((w) => w.replace(/(ing|ed|es|s)$/, "").slice(0, 5)).filter((w) => w.length > 1));
    const said = words(text);
    const scored = this.book.problems.map((p) => {
      const title = [...words(p.title)], hits = title.filter((w) => said.has(w)).length;
      return { p, hits, share: hits / title.length };
    }).filter((s) => s.hits >= 2 && s.share >= 0.5).sort((a, b) => b.hits - a.hits || b.share - a.share);
    const [first, second] = scored;
    return first && (!second || first.hits > second.hits || first.share > second.share) ? { ...first.p, strong: first.hits >= 3 } : undefined;
  }

  /** A problem id as a model may misspell it, such as "transfer-2". */
  problemId(id) {
    const wanted = String(id || "").toLowerCase().trim(), ids = this.book.problems.map((p) => p.id);
    return ids.includes(wanted) ? wanted : ids.find((i) => wanted.startsWith(`${i}-`)) || "";
  }

  receipt(id) {
    const rule = this.rules.get(id);
    if (!rule) return null;
    const doc = this.docs.get(rule.doc);
    return {
      id, plain: rule.plain, quote: rule.quote.join(" … "), clause: rule.clause, page: rule.page,
      document: doc.title, issuer: doc.issuer, date: doc.date, link: rule.page ? `${doc.url}#page=${rule.page}` : doc.url,
      where: rule.page ? `${rule.clause}, page ${rule.page}` : `"${rule.clause}" section`,
      ...(rule.who ? { whoMustAct: rule.who } : {}), ...(doc.note ? { note: doc.note } : {}),
    };
  }

  /** The case as the agents see it. The names say which words are the rule and which are ours. */
  static forAgents(file) {
    if (!file.ok) return file;
    const rename = ({ plain, quote, id, link, ...rest }) => ({ exactRuleWords: quote, ourSummaryNotAQuote: plain, ...rest });
    const { rights, nextSteps, warnings, ...rest } = file;
    // A limit that rests on a condition must never reach a model as plainly "passed".
    // "date needed" is our own label: a model once told a visitor "the deadline is date needed".
    const ask = { incident: "the date it happened", complaint: "the date they complained", request: "the date they asked" };
    const deadlines = file.deadlines.map((d) => (d.status === "date needed" ? { ...d, status: `not known yet, because the visitor has not given ${ask[d.countedFrom] || "the date"}. Ask for it.` }
      : d.onlyIf && d.due ? { ...d, status: `${d.status}, but only if ${d.onlyIf}` } : d));
    return { mainAnswer: rights[0]?.plain, ...rest, deadlines, mustTellVisitor: warnings, rights: rights.map(rename), nextSteps: nextSteps.map(rename) };
  }

  /** The entry for a state that regulates its own electricity, or undefined. */
  state(name) {
    const wanted = String(name).trim().toLowerCase().replace(/ state$/, "");
    return this.book.stateRegulated.states.find((s) => s.name.toLowerCase() === wanted);
  }

  /** Add a rule's time limit to a date. Weekends are skipped for working days; holidays are not known. */
  static due(startIso, limit) {
    let d = parse(startIso);
    if (limit.unit.startsWith("month")) {
      const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + limit.amount);
      d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate()));
      return show(d);
    }
    if (limit.unit === "days") return show(new Date(d.getTime() + limit.amount * DAY));
    if (limit.unit === "hours") return show(new Date(d.getTime() + Math.ceil(limit.amount / 24) * DAY));
    for (let left = limit.amount; left > 0;) {
      d = new Date(d.getTime() + DAY);
      if (d.getUTCDay() !== 0 && d.getUTCDay() !== 6) left -= 1;
    }
    return show(d);
  }

  buildCase({ problemId, state = "", incidentDate = "", complaintDate = "" }, today = Desk.today()) {
    const problem = this.book.problems.find((p) => p.id === problemId);
    if (!problem) return { ok: false, reason: "The desk has no rules for that problem. Say so, and do not guess one." };
    const dates = { incident: incidentDate, complaint: complaintDate, request: complaintDate };
    for (const [name, value] of [["incidentDate", incidentDate], ["complaintDate", complaintDate]]) {
      if (value && !parse(value)) return { ok: false, field: name, reason: "Give the date as YYYY-MM-DD." };
      if (value && value > today) return { ok: false, field: name, reason: `That date is after today, ${today}.` };
    }
    if (incidentDate && complaintDate && complaintDate < incidentDate) {
      return { ok: false, field: "complaintDate", reason: "The complaint date is before the date it happened." };
    }
    const own = problem.sector === "electricity" ? this.state(state) : undefined;
    // A state with its own rules gets only those. A national rule it did not repeat is left out, not mixed in.
    const pick = (ids) => (own?.rules ? ids.map((id) => own.rules[id]).filter(Boolean) : ids);
    const rights = pick(problem.rules), next = pick(problem.next);
    const deadlines = [];
    for (const id of [...rights, ...next]) {
      const rule = this.rules.get(id);
      if (rule.window) { // Time the visitor has to act, not time the company has.
        const base = { rule: id, limit: `${rule.window.amount} ${rule.window.unit}`, countedFrom: rule.window.start, kind: "last day for the visitor to use this right" };
        const until = dates[rule.window.start] && Desk.due(dates[rule.window.start], rule.window);
        deadlines.push(until ? { ...base, until, status: today <= until ? "still open" : "closed" } : { ...base, status: "date needed" });
        continue;
      }
      if (rule.opens) {
        const base = { rule: id, limit: `${rule.opens.amount} ${rule.opens.unit}`, countedFrom: rule.opens.start, kind: "earliest date to go to the regulator" };
        const from = complaintDate && Desk.due(complaintDate, rule.opens);
        deadlines.push(from ? { ...base, from, status: today >= from ? "you can go now" : "not yet" } : { ...base, status: "date needed" });
        continue;
      }
      if (!rule.deadline) continue;
      const start = dates[rule.deadline.start];
      const base = { rule: id, limit: `${rule.deadline.amount} ${rule.deadline.unit}`, countedFrom: rule.deadline.start,
        ...(rule.deadline.onlyIf ? { onlyIf: rule.deadline.onlyIf } : rule.deadline.start === "request" ? { onlyIf: "you had paid or agreed a payment plan, and asked for reconnection on the day you complained" } : {}) };
      if (!start) { deadlines.push({ ...base, status: "date needed" }); continue; }
      const due = Desk.due(start, rule.deadline);
      const late = Math.round((parse(today) - parse(due)) / DAY);
      deadlines.push({ ...base, due, status: late > 0 ? "passed" : late === 0 ? "ends today" : "still running", daysLate: Math.max(0, late) });
    }
    const warnings = [];
    if (problem.sector === "electricity") {
      if (own?.rules) warnings.push(`${own.name} State has its own electricity rules, and those are the ones shown here. Complain to the electricity company first. If it does not fix the problem, go to the ${own.regulator.name}, not NERC.`);
      else if (own) warnings.push(`${own.name} regulates its own electricity market. We found no final customer rules from its regulator, so these are the national rules, and the state may apply different ones. ${own.note ? `${own.note} ` : ""}Complain to the electricity company first, then ask the ${own.regulator.name}, not NERC, which rules apply.`);
      else if (!state.trim()) warnings.push("Ask which state the visitor lives in. Some states now have their own electricity regulator.");
      else warnings.push("This state is not on our list of states with their own electricity regulator. The list was reported in August 2026 and may have grown.");
    }
    const sector = this.sectors.get(problem.sector);
    warnings.push(...(sector?.warnings || []));
    if (problem.gap) warnings.push(problem.gap);
    if (deadlines.some((d) => d.limit.includes("working days"))) warnings.push(Desk.HOLIDAYS);
    for (const w of warnings) this.said.add(w);
    return {
      ok: true, today, problem: { id: problem.id, title: problem.title, sector: problem.sector, ...(problem.when ? { when: problem.when } : {}) },
      state: state.trim(), incidentDate, complaintDate,
      rights: rights.map((id) => this.receipt(id)), nextSteps: next.map((id) => this.receipt(id)),
      ...(own || sector?.regulator ? { regulator: own?.regulator || sector.regulator } : {}),
      ...(this.book.steps?.[problem.sector] ? { visitorNextStep: this.book.steps[problem.sector][complaintDate ? "after" : "first"] } : {}),
      deadlines, warnings, rulesCheckedOn: this.book.checked,
    };
  }

  /** Write the complaint from the case. Every quote is copied from the rulebook, never from the model. */
  letter(file, { company = "", details = "" } = {}) {
    if (!file.ok) return "";
    const line = (r) => `- "${r.quote}"\n  (${r.issuer}, ${r.document}, ${r.date}, ${r.where})`;
    const late = file.deadlines.filter((d) => d.status === "passed" && !d.onlyIf)
      .map((d) => `The ${d.limit} allowed by the rule at ${this.rules.get(d.rule).clause} ended on ${Desk.nice(d.due)}.`);
    const national = file.problem.sector === "electricity" && file.regulator && !this.state(file.state).rules;
    const own = this.sectors.get(file.problem.sector)?.letter || {};
    const out = [
      `Date: ${Desk.nice(file.today)}`, `To: ${own.to || `Customer Complaints, ${company.trim() || "[company name]"}`}`,
      ...(own.about ? [`${own.about}: ${company.trim() || "[add it]"}`] : []),
      `Subject: Complaint - ${file.problem.title}`, "", "Dear Sir or Madam,", "",
      `I am making a formal complaint: ${file.problem.title}.`,
    ];
    if (file.incidentDate) out.push(`${file.problem.when === "received" ? "I received it" : "It happened"} on ${Desk.nice(file.incidentDate)}.`);
    if (file.complaintDate) out.push(`I first complained on ${Desk.nice(file.complaintDate)}.`);
    if (details.trim()) out.push("", details.trim().replace(/\b\d{4}-\d{2}-\d{2}\b/g, (d) => (parse(d) ? Desk.nice(d) : d)));
    if (national) out.push("", "If my state's electricity regulator has replaced these national rules, please tell me which rule you are applying.");
    out.push("", "The rules say:", ...file.rights.map(line));
    if (late.length) out.push("", ...late);
    out.push("", own.ask || "Please correct this and send me your written answer with a complaint number.",
      ...(file.regulator && !own.to ? [`If it is not settled in the time allowed, I will take it to the ${file.regulator.name}.`] : []),
      "", "Name: [your name]", "Phone: [your phone number]", `${own.reference || "Account or meter number"}: [add it yourself before you send this]`);
    return out.join("\n");
  }

  /** True for the name of a problem, which an agent may put in quotation marks. */
  isTitle(text) {
    const wanted = tidy(text).replace(/\.$/, "");
    return this.book.problems.some((p) => tidy(p.title).includes(wanted));
  }

  /** The desk's own warnings, which an agent may repeat. Our plain summaries are left out on purpose: in quotation marks they would look like the rule itself. */
  isOwnNote(text) {
    const wanted = tidy(text).replace(/\.$/, "");
    const notes = [...this.said, Desk.HOLIDAYS, ...this.book.problems.flatMap((p) => [p.gap || "", p.title]), ...this.book.documents.map((d) => d.note || "")];
    return notes.some((note) => tidy(note).includes(wanted));
  }

  /** Whether every sentence only says that the letter is ready, unsent, or needs a name. It is no claim about a law, so it needs no check. */
  static aboutLetter(text) {
    const known = [/^(the|your) (complaint )?letter is (now )?(ready )?((in|on) the (letter )?(box|page)|(in|on) the (letter )?box on the page)$/, /^(it says )?nothing (is|was|has been) sent( yet)?$/,
      /^(please )?(add|the visitor adds|you add) (your|their) own name( and account number)?( yourself)?( before you (send|use) it)?$/];
    const parts = tidy(text).toLowerCase().split(/[.!;]\s*/).filter(Boolean);
    return parts.length > 0 && parts.every((s) => known.some((k) => k.test(s.trim())));
  }

  /** Say whether a piece of text is word for word in the rulebook, and where. */
  checkQuote(text) {
    const wanted = tidy(text).toLowerCase().replace(/^["'\\\s]+|["'\\\s.,;:]+$/g, ""); // Capital letters may differ, words may not.
    if (wanted.length < 12) return { ok: false, reason: "Give at least 12 characters of the quote." };
    const pieces = wanted.split(/\s*(?:…|\.\.\.)\s*/).filter(Boolean);
    const found = [];
    for (const rule of this.rules.values()) {
      const parts = rule.quote.map((part) => tidy(part).toLowerCase());
      if (pieces.every((piece) => piece.length >= 8 && parts.some((part) => part.includes(piece)))) {
        found.push(this.receipt(rule.id));
      }
    }
    if (found.length) {
      const others = [...new Set(found.slice(1).map((r) => `${r.issuer}, ${r.document}, ${r.where}`))];
      return { ok: true, found: true, receipt: found[0], ...(others.length ? { sameWordsAlsoIn: others } : {}) };
    }
    return { ok: true, found: false, reason: "These exact words are not in the rules this desk holds." };
  }
}
