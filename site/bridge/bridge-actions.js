// What other agent sites may ask this desk, after their visitor agrees. Both only read.
import { Desk } from "../js/desk.js";
const ready = Desk.load();
const shared = { effect: "read", availability: "bridge", callerOrigins: ["*"] };
const text = (description, maxLength) => ({ type: "string", maxLength, description });

export function registerActions(actions) {
  actions.register({ ...shared, name: "find_customer_rule", execute: async (args) => Desk.forAgents((await ready).buildCase(args)),
    description: "Nigerian bank, electricity and phone network customers: get the official rule for a problem as exact quotes with document, clause, page and time limits. Send no names or account numbers.",
    inputSchema: { type: "object", additionalProperties: false, required: ["problemId"], properties: {
      problemId: { type: "string", enum: ["atm-own", "atm-other", "pos-web", "airtime-app", "transfer", "fraud", "charges", "cut-off", "estimated", "meter", "tel-deduction", "tel-recharge"], description: "The problem." },
      state: text("Nigerian state, for electricity.", 40), incidentDate: text("YYYY-MM-DD.", 10), complaintDate: text("YYYY-MM-DD.", 10) } } });
  actions.register({ ...shared, name: "check_quote", execute: async ({ quote }) => (await ready).checkQuote(quote),
    description: "Check whether some words are exactly in the Nigerian customer rules this desk holds, and where.",
    inputSchema: { type: "object", additionalProperties: false, required: ["quote"], properties: { quote: text("The words to check.", 1200) } } });
}
export default { registerActions };
