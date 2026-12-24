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

export class Desk {
  static HOLIDAYS = "Working days leave out weekends. We do not take out public holidays.";

  constructor(book) {
    this.book = book;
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

  receipt(id) {
    const rule = this.rules.get(id);
    if (!rule) return null;
    const doc = this.docs.get(rule.doc);
    return {
      id, plain: rule.plain, quote: rule.quote.join(" … "), clause: rule.clause, page: rule.page,
      document: doc.title, issuer: doc.issuer, date: doc.date, link: `${doc.url}#page=${rule.page}`,
      ...(doc.note ? { note: doc.note } : {}),
    };
  }

  /** The case as the agents see it. The names say which words are the rule and which are ours. */
  static forAgents(file) {
    if (!file.ok) return file;
    const rename = ({ plain, quote, id, link, ...rest }) => ({ exactRuleWords: quote, ourSummaryNotAQuote: plain, ...rest });
    const { rights, nextSteps, warnings, ...rest } = file;
    return { ...rest, mustTellVisitor: warnings, rights: rights.map(rename), nextSteps: nextSteps.map(rename) };
  }

  /** Add a rule's time limit to a date. Weekends are skipped for working days; holidays are not known. */
  static due(startIso, limit) {
    let d = parse(startIso);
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
    const deadlines = [];
    for (const id of [...problem.rules, ...problem.next]) {
      const rule = this.rules.get(id);
      if (!rule.deadline) continue;
      const start = dates[rule.deadline.start];
      const base = { rule: id, limit: `${rule.deadline.amount} ${rule.deadline.unit}`, countedFrom: rule.deadline.start };
      if (!start) { deadlines.push({ ...base, status: "date needed" }); continue; }
      const due = Desk.due(start, rule.deadline);
      const late = Math.round((parse(today) - parse(due)) / DAY);
      deadlines.push({ ...base, due, status: late > 0 ? "passed" : late === 0 ? "ends today" : "still running", daysLate: Math.max(0, late) });
    }
    const warnings = [];
    if (problem.sector === "electricity") {
      const known = this.book.stateRegulated;
      const match = known.states.find((s) => s.toLowerCase() === state.trim().toLowerCase().replace(/ state$/, ""));
      if (match) warnings.push(`${match} is reported to regulate its own electricity market. These are the national rules, and the state regulator may use different ones. Complain to the electricity company first, then ask the ${match} State regulator, not NERC, which rules apply.`);
      else if (!state.trim()) warnings.push("Ask which state the visitor lives in. Some states now have their own electricity regulator.");
      else warnings.push("This state is not on our list of states with their own electricity regulator. The list was reported in August 2026 and may have grown.");
    }
    if (problem.gap) warnings.push(problem.gap);
    if (deadlines.some((d) => d.limit.includes("working days"))) warnings.push(Desk.HOLIDAYS);
    return {
      ok: true, today, problem: { id: problem.id, title: problem.title, sector: problem.sector },
      state: state.trim(), incidentDate, complaintDate,
      rights: problem.rules.map((id) => this.receipt(id)), nextSteps: problem.next.map((id) => this.receipt(id)),
      deadlines, warnings, rulesCheckedOn: this.book.checked,
    };
  }

  /** Write the complaint from the case. Every quote is copied from the rulebook, never from the model. */
  letter(file, { company = "", details = "" } = {}) {
    if (!file.ok) return "";
    const line = (r) => `- "${r.quote}"\n  (${r.issuer}, ${r.document}, ${r.date}, ${r.clause}, page ${r.page})`;
    const late = file.deadlines.filter((d) => d.status === "passed")
      .map((d) => `The ${d.limit} allowed by the rule at ${this.rules.get(d.rule).clause} ended on ${d.due}.`);
    const own = file.state && this.book.stateRegulated.states.some((s) => s.toLowerCase() === file.state.toLowerCase().replace(/ state$/, ""));
    const out = [
      `Date: ${file.today}`, `To: Customer Complaints, ${company.trim() || "[company name]"}`,
      `Subject: Complaint - ${file.problem.title}`, "", "Dear Sir or Madam,", "",
      `I am making a formal complaint: ${file.problem.title}.`,
    ];
    if (file.incidentDate) out.push(`It happened on ${file.incidentDate}.`);
    if (file.complaintDate) out.push(`I first complained on ${file.complaintDate}.`);
    if (details.trim()) out.push("", details.trim());
    if (own) out.push("", "If my state's electricity regulator has replaced these national rules, please tell me which rule you are applying.");
    out.push("", "The rules say:", ...file.rights.map(line));
    if (late.length) out.push("", ...late);
    out.push("", "Please correct this and send me your written answer with a complaint number.",
      "", "Name: [your name]", "Phone: [your phone number]", "Account or meter number: [add it yourself before you send this]");
    return out.join("\n");
  }

  /** The desk's own warnings, which an agent may repeat. Our plain summaries are left out on purpose: in quotation marks they would look like the rule itself. */
  isOwnNote(text) {
    const wanted = tidy(text).replace(/\.$/, "");
    const notes = [Desk.HOLIDAYS, ...this.book.problems.flatMap((p) => [p.gap || "", p.title]), ...this.book.documents.map((d) => d.note || "")];
    return notes.some((note) => tidy(note).includes(wanted));
  }

  /** Say whether a piece of text is word for word in the rulebook, and where. */
  checkQuote(text) {
    const wanted = tidy(text).replace(/^["']+|["']+$/g, "");
    if (wanted.length < 12) return { ok: false, reason: "Give at least 12 characters of the quote." };
    const pieces = wanted.split(/\s*(?:…|\.\.\.)\s*/).filter(Boolean);
    for (const rule of this.rules.values()) {
      const parts = rule.quote.map(tidy);
      if (pieces.every((piece) => piece.length >= 8 && parts.some((part) => part.includes(piece)))) {
        return { ok: true, found: true, receipt: this.receipt(rule.id) };
      }
    }
    return { ok: true, found: false, reason: "These exact words are not in the rules this desk holds." };
  }
}
