import { Desk } from "./desk.js";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

const ICONS = {
  bank: "M4 9h24v15H4zM4 14h24M8 20h6",
  electricity: "M12 27h8M12.500 23.500c0-3-4.500-4.500-4.500-10a8 8 0 0 1 16 0c0 5.500-4.500 7-4.500 10zM17 9l-3 5h4l-3 5",
  telecom: "M10 3h12v26H10zM14 25h4M10 7h12",
};
const SECTORS = [["bank", "Bank"], ["electricity", "Light"], ["telecom", "Network"]];
const ASKS = ["POS payment failed on 20 December but my bank debited me.", "NEPA cut my light in Lagos and I have paid. Wetin I fit do?", "MTN chop my airtime for no reason."];

export class Page {
  static ready = Desk.load().then((desk) => new Page(desk));

  constructor(desk) {
    this.desk = desk;
    this.file = null;
    for (const [sector, label] of SECTORS) {
      const tab = el("button"); Object.assign(tab, { type: "button", value: sector });
      const icon = document.createElementNS("http://www.w3.org/2000/svg", "svg"); icon.setAttribute("viewBox", "0 0 32 32"); icon.setAttribute("aria-hidden", "true");
      const path = document.createElementNS("http://www.w3.org/2000/svg", "path"); path.setAttribute("d", ICONS[sector]); icon.append(path);
      tab.append(icon, el("span", "", label)); tab.addEventListener("click", () => this.sector(sector)); $("sectors").append(tab);
      const group = el("fieldset", "sector"); group.dataset.sector = sector; group.append(el("legend", "", label));
      for (const p of desk.problems(sector)) {
        const row = el("label", "problem"); const radio = el("input");
        Object.assign(radio, { type: "radio", name: "problem", value: p.id, required: true });
        row.append(radio, el("span", "", p.title)); group.append(row);
      }
      $("problems").append(group);
    }
    $("incident").max = $("complained").max = Desk.today();
    $("case-form").addEventListener("change", () => this.fields());
    $("case-form").addEventListener("submit", (event) => { event.preventDefault(); this.file = null; this.open(this.typed()); $("case").focus(); });
    $("write").addEventListener("click", () => this.write({ company: $("company").value, details: $("details").value }));
    $("copy").addEventListener("click", async () => {
      try { await navigator.clipboard.writeText($("letter").value); $("copied").textContent = "Copied."; }
      catch { $("letter").select(); $("copied").textContent = "Select the text and copy it."; }
    });
    for (const s of ["Abia", "Adamawa", "Akwa Ibom", "Anambra", "Bauchi", "Bayelsa", "Benue", "Borno", "Cross River", "Delta", "Ebonyi", "Edo", "Ekiti", "Enugu", "FCT Abuja", "Gombe", "Imo", "Jigawa", "Kaduna", "Kano", "Katsina", "Kebbi", "Kogi", "Kwara", "Lagos", "Nasarawa", "Niger", "Ogun", "Ondo", "Osun", "Oyo", "Plateau", "Rivers", "Sokoto", "Taraba", "Yobe", "Zamfara"]) { const o = el("option"); o.value = s; $("states").append(o); }
    for (const d of desk.book.documents) {
      const item = el("li"); const link = el("a", "", d.title); Object.assign(link, { href: d.url, target: "_blank", rel: "noopener" });
      item.append(link, `${d.issuer}, ${d.date}.${d.note ? ` ${d.note}` : ""}`); $("documents").append(item);
    }
    for (const text of ASKS) {
      const ask = el("button", "", text); ask.type = "button";
      ask.addEventListener("click", () => {
        const box = document.getElementById("ns-input"); if (!box) return;
        box.value = text; box.dispatchEvent(new Event("input", { bubbles: true })); box.focus();
      });
      $("asks").append(ask);
    }
    this.sector("bank");
  }

  /** Show one group of problems. A choice made in another group is cleared, so nothing hidden is sent. */
  sector(name) {
    for (const tab of $("sectors").children) tab.setAttribute("aria-pressed", String(tab.value === name));
    for (const group of $("problems").children) {
      group.hidden = group.dataset.sector !== name;
      if (group.hidden) for (const radio of group.querySelectorAll("input")) radio.checked = false;
    }
    this.fields();
  }

  typed() {
    return { problemId: new FormData($("case-form")).get("problem") || "", state: $("state").value, incidentDate: $("incident").value, complaintDate: $("complained").value };
  }

  fields() {
    const problem = this.desk.book.problems.find((p) => p.id === this.typed().problemId);
    $("more").hidden = !problem;
    $("state-row").hidden = problem?.sector !== "electricity";
    if ($("state-row").hidden) $("state").value = "";
  }

  /** Open a case on the page. The form and the agents both come through here. */
  open(input) {
    const file = this.desk.buildCase(input);
    if (!file.ok && this.file) return file; // Keep the open case when a later request is refused.
    $("empty").hidden = true;
    const box = $("case"); box.replaceChildren(); box.hidden = false;
    if (!file.ok) { this.file = null; $("letter-box").hidden = true; box.append(el("p", "refused", file.reason)); return file; }
    this.file = file;
    this.sector(file.problem.sector);
    const radio = document.querySelector(`input[name=problem][value="${CSS.escape(file.problem.id)}"]`);
    if (radio) radio.checked = true;
    this.fields();
    $("state").value = file.state; $("incident").value = file.incidentDate; $("complained").value = file.complaintDate;
    box.append(el("h2", "", file.problem.title));
    box.append(this.verdict(file));
    for (const w of file.warnings) box.append(el("p", "warning", w));
    const noted = new Set(); // A document's note is shown once, not under every quote.
    const card = (r) => { const made = Page.card(noted.has(r.note) ? { ...r, note: "" } : r); noted.add(r.note); return made; };
    const fold = (r) => { const d = el("details", "rule"); d.append(el("summary", "", r.plain), card(r)); return d; };
    const [first, ...others] = file.rights; const main = card(first); main.classList.add("main-rule");
    box.append(el("h3", "", "What the rule says"), main);
    const jump = el("button", "jump", "Write my complaint"); jump.type = "button"; jump.addEventListener("click", () => { $("letter-box").scrollIntoView(); $("company").focus({ preventScroll: true }); });
    box.append(jump);
    if (others.length) box.append(el("h3", "", others.length === 1 ? "One more rule that helps you" : `${others.length} more rules that help you`), ...others.map(fold));
    if (file.nextSteps.length) box.append(el("h3", "", "If they do not fix it"), ...file.nextSteps.map(fold));
    if (file.regulator) box.append(Page.regulator(file.regulator, this.desk.book.stateRegulated));
    $("letter-box").hidden = false; $("letter").value = ""; $("letter-out").hidden = true; $("copied").textContent = "";
    return file;
  }

  /** The answer first, then every date in order. */
  verdict(file) {
    const box = el("div", "verdict");
    const dated = file.deadlines.filter((d) => d.due && !d.onlyIf);
    const late = dated.filter((d) => d.status === "passed").sort((a, b) => b.daysLate - a.daysLate)[0];
    const next = dated.filter((d) => d.status !== "passed").sort((a, b) => a.due.localeCompare(b.due))[0];
    const missing = file.deadlines.find((d) => d.status === "date needed");
    let big = "Here is what the rules give you";
    if (late) { big = `They are ${late.daysLate} day${late.daysLate === 1 ? "" : "s"} late`; box.classList.add("late"); }
    else if (next) big = next.status === "ends today" ? "Their time ends today" : `They have until ${Desk.nice(next.due)}`;
    else if (missing) big = `They have ${missing.limit}`;
    box.append(el("p", "big", big));
    const days = [];
    if (file.incidentDate) days.push([file.incidentDate, "", "It happened"]);
    if (file.complaintDate) days.push([file.complaintDate, "", "You complained"]);
    days.push([file.today, "today", "Today"]);
    for (const d of file.deadlines) {
      const rule = this.desk.receipt(d.rule).plain;
      if (d.kind && d.from) days.push([d.from, d.status === "not yet" ? "" : "open", d.status === "not yet" ? "From here you can go to the regulator" : "You can go to the regulator now"]);
      else if (d.due) days.push([d.due, d.status === "passed" && !d.onlyIf ? "passed" : "", d.onlyIf ? `${rule} This date is right only if ${d.onlyIf}.` : rule]);
    }
    days.sort((a, b) => a[0].localeCompare(b[0]));
    const list = el("ol", "days");
    for (const [date, kind, text] of days) { const item = el("li", kind); item.append(el("strong", "", Desk.nice(date)), el("span", "", text)); list.append(item); }
    const wanted = [...new Set(file.deadlines.filter((d) => d.status === "date needed").map((d) => (d.countedFrom === "incident" ? "the date it happened" : "the date you complained")))];
    if (wanted.length) list.append(el("li", "ask", `Add ${wanted.join(" and ")} to see ${file.deadlines.some((d) => d.due) ? "the other" : "the"} time limits.`));
    if (list.children.length > 1) box.append(list);
    return box;
  }

  static regulator(r, source) {
    const card = el("article", "regulator"); card.append(el("h3", "", r.name));
    const buttons = el("div", "contact");
    const add = (text, href) => { const link = el("a", "", text); link.href = href; buttons.append(link); };
    if (r.phone) add(`Call ${r.phone}`, `tel:${r.phone.replace(/ /g, "")}`);
    if (r.email) add(r.email, `mailto:${r.email}`);
    if (r.website) add("Website", r.website);
    if (buttons.children.length) card.append(buttons);
    if (r.address) card.append(el("p", "", r.address));
    if (!buttons.children.length && !r.address) card.append(el("p", "", "NERC's directory lists no phone, email or address for this regulator yet."));
    const from = el("a", "", "NERC's directory"); from.href = source.contacts;
    const note = el("p", "note", `${source.contactsNote} See `); note.append(from, "."); card.append(note);
    return card;
  }

  static card(r) {
    const card = el("article", "receipt"); const quote = el("blockquote", "", r.quote); quote.cite = r.link;
    const foot = el("footer"); const link = el("a", "", `${r.document}, ${r.where}`);
    Object.assign(link, { href: r.link, target: "_blank", rel: "noopener" });
    foot.append(el("span", "stamp", "Word for word"), el("span", "", `${r.issuer}, ${r.date}`), link);
    card.append(el("p", "plain", r.plain), quote, foot); if (r.note) card.append(el("p", "note", r.note));
    return card;
  }

  write(options) {
    if (!this.file) return { ok: false, reason: "Open a case first." };
    $("letter").value = this.desk.letter(this.file, options); $("letter-box").hidden = false; $("letter-out").hidden = false;
    return { ok: true, letter: $("letter").value, note: "The letter is on the page. Nothing was sent. The visitor adds their own name and account number." };
  }
}
