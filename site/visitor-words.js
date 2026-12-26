// Small models fill in blanks: a state nobody named, a date from another year, a made-up amount.
// This file lets through only what the visitor typed, so the case and the letter never carry a guess.
const DAY = 86400000;
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const COUNTS = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const STATES = ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara", "Abuja", "FCT"];
const COMMON = new Set(["bank", "plc", "limited", "ltd", "nigeria", "the", "company", "loan", "app", "police", "station", "electricity", "distribution", "network", "seller", "state", "and", "command", "division"]);
const iso = (y, m, d) => { const x = new Date(Date.UTC(y, m - 1, d)); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? x.toISOString().slice(0, 10) : ""; };
const back = (today, days) => new Date(Date.parse(today) - days * DAY).toISOString().slice(0, 10);

export class VisitorWords {
  /** Every message the visitor has typed in the chat, oldest first. */
  static messages(root = document) {
    return [...root.querySelectorAll("#ns-msgs .ns-msg.user")].map((m) => m.textContent.trim()).filter(Boolean);
  }

  constructor(messages, today) { this.messages = messages; this.today = today; this.text = messages.join("\n"); }

  /** Dates that can be read exactly from the words, and whether they also point to a time loosely, as in "last week". */
  dates() {
    const found = new Set(), t = this.text.toLowerCase(), year = Number(this.today.slice(0, 4));
    const add = (y, m, d) => {
      let made = iso(y ? Number(y) : year, m, Number(d));
      if (!y && made > this.today) made = iso(year - 1, m, Number(d));
      if (made) found.add(made);
    };
    const month = `(${MONTHS.join("|")})[a-z]*\\.?`;
    for (const m of t.matchAll(/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g)) add(m[1], Number(m[2]), m[3]);
    for (const m of t.matchAll(/\b(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})\b/g)) add(m[3], Number(m[2]), m[1]);
    for (const m of t.matchAll(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?(?: of)? ${month},?(?: (\\d{4}))?\\b`, "g"))) add(m[3], MONTHS.indexOf(m[2]) + 1, m[1]);
    for (const m of t.matchAll(new RegExp(`\\b${month} (\\d{1,2})(?:st|nd|rd|th)?\\b,?(?: (\\d{4}))?`, "g"))) add(m[3], MONTHS.indexOf(m[1]) + 1, m[2]);
    if (/\b(today|tonight|this (morning|afternoon|evening)|just now|right now)\b/.test(t)) found.add(this.today);
    if (/\b(yesterday|last night)\b/.test(t)) found.add(back(this.today, 1));
    for (const m of t.matchAll(/\b(\d{1,3}|an?|one|two|three|four|five|six|seven|eight|nine|ten) (day|week)s? (?:ago|back|now)\b/g)) found.add(back(this.today, (COUNTS[m[1]] || Number(m[1])) * (m[2] === "week" ? 7 : 1)));
    return { exact: [...found].sort(), loose: /\b(last|since|(mon|tues|wednes|thurs|fri|satur|sun)day|weekend|months?|christmas|few|couple|\d+(st|nd|rd|th))\b/.test(t) };
  }

  /** The day they say they complained, read only from wording such as "I complained to them on 20 December". */
  complained() {
    const after = this.messages.flatMap((m) => [...m.matchAll(/\b(?:complained|reported it|lodged a complaint)\b(?! about| for| of)([^.?!\n]*)/gi)].map((x) => x[1]));
    const near = after.map((s) => /^(?: (?:to|with|at) (?:\S+ ?){1,4}?)?(?: ?on)? ?(?:the )?(?=\d|yesterday|today|this|last|an? |one|two|three|four|five|six|seven|eight|nine|ten|[a-z]{3,9} \d)/i.test(s) ? new VisitorWords([s], this.today).dates().exact : []);
    const found = [...new Set(near.filter((d) => d.length === 1).flat())];
    return found.length ? found[found.length - 1] : "";
  }

  /** Keep the model's date if the words support it. Otherwise use the only date they give, or none. */
  date(value, isComplaint) {
    if (!value) return "";
    if (isComplaint && !/complain|report|\btold\b|call(ed)?\b|contact|wrote|email|visit|went to|ticket|lodge|spoke/i.test(this.text)) return "";
    const { exact, loose } = this.dates();
    if (exact.includes(value)) return value;
    if (loose && value <= this.today && Date.parse(value) > Date.parse(this.today) - 400 * DAY) return value;
    return exact.length === 1 && !isComplaint ? exact[0] : "";
  }

  /** The one state they named. A town is not enough: the agent asks. */
  state() {
    const named = STATES.filter((s) => new RegExp(`\\b${s}\\b`, "i").test(this.text));
    return named.length === 1 ? (named[0] === "FCT" ? "Abuja" : named[0]) : "";
  }

  /** What the agent asked for, less anything the visitor never said. */
  caseInput(args) {
    if (!this.messages.length) return args;
    const named = args.state && new RegExp(`\\b${args.state.trim().replace(/ state$/i, "").replace(/[^a-z ]/gi, "")}\\b`, "i").test(this.text);
    return { ...args, state: named ? args.state : this.state(), incidentDate: this.date(args.incidentDate, false), complaintDate: this.complained() || this.date(args.complaintDate, true) };
  }

  /** The company as they named it, and what happened. If the model's account has a number they never typed, their own words are used. */
  letterInput({ company = "", details = "" }, file = null) {
    if (!this.messages.length) return { company, details };
    const text = this.text.toLowerCase(), squash = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
    const words = company.toLowerCase().match(/[a-z0-9]{2,}/g) || [];
    const known = words.some((w) => !COMMON.has(w) && new RegExp(`\\b${w}\\b`).test(text)) || (words.some((w) => !COMMON.has(w)) && squash(this.text).includes(squash(company)));
    const numbers = (s) => (s.replace(/(\d),(?=\d{3})/g, "$1").match(/\d+/g) || []).map(Number);
    const said = new Set([...numbers(this.text), ...this.dates().exact.flatMap((d) => d.split("-").map(Number))]);
    const invented = numbers(details).some((n) => !said.has(n)) || /[$€£]/.test(details) && !/[$€£]/.test(this.text);
    // A small model may paste the rule in as if the visitor had said it.
    const runs = (t) => { const w = t.toLowerCase().match(/[a-z0-9']+/g) || []; return w.slice(5).map((_, i) => w.slice(i, i + 6).join(" ")); };
    const rules = new Set((file ? [...file.rights, ...file.nextSteps] : []).flatMap((r) => [...runs(r.plain), ...runs(r.quote)])), typed = new Set(runs(this.text));
    const pasted = runs(details).some((r) => rules.has(r) && !typed.has(r));
    return { company: known ? company : "", details: invented || pasted ? this.own() : details };
  }

  /** Their own account: what they typed, less requests to us such as "Write the letter". */
  own() {
    const ask = /\b(letter|draft|quote|what is the rule|can they|wetin i fit do|what can i do|help me)\b/i;
    return this.messages.flatMap((m) => m.split(/(?<=[.?!])\s+|\n+/)).filter((s) => s && !ask.test(s)).join(" ").slice(0, 600);
  }
}
