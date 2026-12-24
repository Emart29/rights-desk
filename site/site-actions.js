// What the agents can do here. Every fact comes from js/desk.js, which only knows quoted rules.
import { Desk } from "./js/desk.js";
import { Page } from "./js/page.js";
const text = (description, maxLength = 300) => ({ type: "string", maxLength, description });
const object = (properties, required = []) => ({ type: "object", additionalProperties: false, required, properties });

export function registerActions(actions) {
  actions.register({ name: "list_problems", effect: "read", execute: async ({ sector }) => (await Page.ready).desk.problems(sector),
    description: "List the problems this desk has official rules for, with the ids to use and what to ask the visitor.",
    inputSchema: object({ sector: { type: "string", enum: ["bank", "electricity", "telecom", "loan", "shopping", "police"], description: "Leave out for all." } }) });
  actions.register({ name: "open_case", effect: "read", execute: async (args) => Desk.forAgents((await Page.ready).open(args)),
    description: "Look up the rules for one problem and show the case on the page. Returns exact quotes with document, clause and page, time limits already worked out, warnings and next steps. Changes no account and sends nothing.",
    inputSchema: object({ problemId: text("An id from website_list_problems.", 40), state: text("Nigerian state, for electricity problems.", 40),
      incidentDate: text("When it happened, or for shopping when the goods arrived, YYYY-MM-DD, only if the visitor said.", 10), complaintDate: text("When the visitor complained, YYYY-MM-DD, only if they said.", 10) }, ["problemId"]) });
  actions.register({ name: "check_quote", effect: "read", execute: async ({ quote }) => (await Page.ready).desk.checkQuote(quote),
    description: "Check whether some words are exactly in the official rules this desk holds, and where.",
    inputSchema: object({ quote: text("The words to check.", 1200) }, ["quote"]) });
  actions.register({ name: "write_complaint", effect: "write", execute: async (args) => (await Page.ready).write(args),
    description: "Write the complaint letter for the case that is open, into the letter box on the page. The visitor can edit it. Nothing is sent. Open the case first.",
    inputSchema: object({ company: text("The bank, electricity company, network, lender or seller, if known. For the police: the station or command.", 80), details: text("One to three plain sentences of what the visitor said happened. No account numbers, card numbers, BVN, PIN or password.", 600) }) });
}
export default { registerActions };
