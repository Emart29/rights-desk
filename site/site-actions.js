// What the agents can do here. Every fact comes from js/desk.js, which only knows quoted rules.
import { Desk } from "./js/desk.js";
import { Page } from "./js/page.js";
import { VisitorWords } from "./visitor-words.js";
import { AnswerCheck } from "./answer-check.js";
const text = (description, maxLength = 300) => ({ type: "string", maxLength, description });
const object = (properties, required = []) => ({ type: "object", additionalProperties: false, required, properties });

/** Open a case for the chat with only the state and dates the visitor typed, and remember it for the check under the answer. */
const openCase = (page, args) => {
  const file = page.open(new VisitorWords(VisitorWords.messages(), Desk.today()).caseInput(args));
  if (file.ok) AnswerCheck.note(file);
  return file;
};

let written = null; // The last letter an agent wrote, so one request from the visitor gives one letter.

export function registerActions(actions) {
  actions.register({ name: "list_problems", effect: "read", execute: async ({ sector }) => { AnswerCheck.note(null); return (await Page.ready).desk.problems(sector); },
    description: "List the problems this desk has official rules for, with the ids to use and what to ask the visitor.",
    inputSchema: object({ sector: { type: "string", enum: ["bank", "electricity", "telecom", "loan", "shopping", "police"], description: "Leave out for all." } }) });
  actions.register({ name: "open_case", effect: "read", execute: async (args) => Desk.forAgents(openCase(await Page.ready, args)),
    description: "Look up the rules for one problem and show the case on the page. Returns exact quotes with document, clause and page, time limits already worked out, warnings and next steps. Changes no account and sends nothing.",
    inputSchema: object({ problemId: text("An id from website_list_problems.", 40), state: text("Nigerian state, for electricity problems.", 40),
      incidentDate: text("When it happened, or for shopping when the goods arrived, YYYY-MM-DD, only if the visitor said.", 10), complaintDate: text("When the visitor complained, YYYY-MM-DD, only if they said.", 10) }, ["problemId"]) });
  actions.register({ name: "check_quote", effect: "read", execute: async ({ quote }) => { AnswerCheck.note(null); return (await Page.ready).desk.checkQuote(quote); },
    description: "Check whether some words are exactly in the official rules this desk holds, and where.",
    inputSchema: object({ quote: text("The words to check.", 1200) }, ["quote"]) });
  actions.register({ name: "write_complaint", effect: "write", execute: async ({ problemId, incidentDate, complaintDate, state, ...args }) => {
      const page = await Page.ready; AnswerCheck.note(null);
      const visitor = new VisitorWords(VisitorWords.messages(), Desk.today());
      if (problemId && !page.desk.problems().some((p) => p.id === problemId)) problemId = ""; // Not a real id.
      if (!page.file && !problemId) { const near = page.desk.closest(visitor.text); if (near?.strong) problemId = near.id; }
      if (!page.file && !problemId) return { ok: false, reason: "No case is open. Call this once more with the problemId that fits.", problemIds: Object.fromEntries(page.desk.problems().map((p) => [p.id, p.title])) };
      if (problemId && page.file?.problem.id !== problemId) { const file = openCase(page, { problemId, incidentDate, complaintDate, state }); if (!file.ok) return file; }
      else if (page.file) { // They may have given the complaint date after the case was opened.
        const said = visitor.complained(), { state: s, incidentDate: i } = page.file;
        if (said && said !== page.file.complaintDate && !(i && said < i)) page.open({ problemId: page.file.problem.id, state: s, incidentDate: i, complaintDate: said });
      }
      const input = visitor.letterInput(args, page.file);
      // A small model once wrote the same letter twelve times and then told the visitor it could not help.
      if (written && written.text === visitor.text && written.file === page.file && (written.company || !input.company)) {
        return { ok: true, problem: page.file.problem.title, note: "The letter is already written. Do not call this again. Reply now that the letter is in the box on the page, nothing was sent, and the visitor adds their own name and account number." };
      }
      const result = page.write(input);
      if (result.ok) written = { text: visitor.text, file: page.file, company: input.company };
      return { problem: page.file.problem.title, ...result, ...(input.company ? {} : { companyLeftBlank: "The visitor has not named it. Ask them to add it." }) };
    },
    description: "Write the complaint letter for the case that is open, into the letter box on the page. The visitor can edit it. Nothing is sent. If no case is open yet, give the problemId and dates and this opens it. For a field you were not told, send an empty string \"\".",
    inputSchema: object({ problemId: text("Only if no case is open: the id of the problem.", 40), incidentDate: text("YYYY-MM-DD, only if the visitor said.", 10), complaintDate: text("YYYY-MM-DD, only if they said.", 10), state: text("Only if they said.", 40),
      company: text("The bank, electricity company, network, lender or seller, if known. For the police: the station or command.", 80), details: text("One to three plain sentences of what the visitor said happened. No account numbers, card numbers, BVN, PIN or password.", 600) }) });
}
export default { registerActions };
