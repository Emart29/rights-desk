import { Desk } from "./desk.js";
const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text) n.textContent = text; return n; };

export class Page {
  static ready = Desk.load().then((desk) => new Page(desk));

  constructor(desk) {
    this.desk = desk;
    this.file = null;
    for (const [sector, label] of [["bank", "Bank"], ["electricity", "Electricity"], ["telecom", "Phone network"]]) {
      const group = el("fieldset", "sector"); group.append(el("legend", "", label));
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
      item.append(link, ` ${d.issuer}, ${d.date}.${d.note ? ` ${d.note}` : ""}`); $("documents").append(item);
    }
    this.fields();
  }

  typed() {
    return { problemId: new FormData($("case-form")).get("problem") || "", state: $("state").value, incidentDate: $("incident").value, complaintDate: $("complained").value };
  }

  fields() {
    const problem = this.desk.book.problems.find((p) => p.id === this.typed().problemId);
    $("state-row").hidden = problem?.sector !== "electricity";
    if ($("state-row").hidden) $("state").value = "";
  }

  /** Open a case on the page. The form and the agents both come through here. */
  open(input) {
    const file = this.desk.buildCase(input);
    if (!file.ok && this.file) return file; // Keep the open case when a later request is refused.
    const box = $("case"); box.replaceChildren(); box.hidden = false;
    if (!file.ok) { this.file = null; $("letter-box").hidden = true; box.append(el("p", "refused", file.reason)); return file; }
    this.file = file;
    const radio = document.querySelector(`input[name=problem][value="${CSS.escape(file.problem.id)}"]`);
    if (radio) radio.checked = true;
    this.fields();
    $("state").value = file.state; $("incident").value = file.incidentDate; $("complained").value = file.complaintDate;
    box.append(el("h2", "", file.problem.title));
    if (file.deadlines.length) {
      const list = el("ul", "deadlines");
      for (const d of file.deadlines) {
        const rule = this.desk.receipt(d.rule);
        const text = d.due ? (d.status === "passed" ? `Ended ${d.due}, ${d.daysLate} day${d.daysLate === 1 ? "" : "s"} ago` : d.status === "ends today" ? "Ends today" : `Ends ${d.due}`)
          : `Add the ${d.countedFrom === "incident" ? "date it happened" : "date you complained"} to see this`;
        const item = el("li", d.status.replace(/ /g, "-")); item.append(el("strong", "", text), el("span", "", rule.plain)); list.append(item);
      }
      box.append(el("h3", "", "Time limits"), list);
    }
    for (const w of file.warnings) box.append(el("p", "warning", w));
    box.append(el("h3", "", "What the rules say"), ...file.rights.map(Page.card), el("h3", "", "If they do not fix it"), ...file.nextSteps.map(Page.card));
    $("letter-box").hidden = false; $("letter").value = ""; $("copied").textContent = "";
    return file;
  }

  static card(r) {
    const card = el("article", "receipt"); const quote = el("blockquote", "", r.quote); quote.cite = r.link;
    const foot = el("footer"); const link = el("a", "", `${r.document}, ${r.clause}, page ${r.page}`);
    Object.assign(link, { href: r.link, target: "_blank", rel: "noopener" });
    foot.append(el("span", "stamp", "Word for word"), el("span", "", `${r.issuer}, ${r.date}`), link);
    card.append(el("p", "plain", r.plain), quote, foot); if (r.note) card.append(el("p", "note", r.note));
    return card;
  }

  write(options) {
    if (!this.file) return { ok: false, reason: "Open a case first." };
    $("letter").value = this.desk.letter(this.file, options); $("letter-box").hidden = false;
    return { ok: true, letter: $("letter").value, note: "The letter is on the page. Nothing was sent. The visitor adds their own name and account number." };
  }
}
