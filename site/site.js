import { Page } from "./js/page.js";
import { ChatFollow } from "./chat-follow.js";
import { QuoteGuard } from "./quote-guard.js";
import { AnswerCheck } from "./answer-check.js";
import { VisitorWords } from "./visitor-words.js";
import { Desk } from "./js/desk.js";

const status = document.querySelector("#assistant-status");
try {
  const page = await Page.ready;
  const base = new URL("./", import.meta.url).href;
  const { boot } = await import("./runtime/index.js");
  const { engine } = await boot("#agent-app", { originUrl: base, sandboxWorkerUrl: new URL("runtime/sandbox-worker.js", base).href });
  const root = document.querySelector("#agent-app");
  ChatFollow.start(root); AnswerCheck.show = (problemId) => { page.open(new VisitorWords(VisitorWords.messages(), Desk.today()).caseInput({ problemId })); document.querySelector("#case").scrollIntoView(); };
  QuoteGuard.start(root, page.desk);
  const needsKey = !engine.mockLLM && !engine.publisherFundedLLM && (!engine.byokKey || engine.byokKey === "demo");
  status.textContent = needsKey ? "To chat, add your AI provider key in AI model settings. The form above works without one." : "The agents are ready.";
} catch (error) {
  status.textContent = "The agents could not load. The form above still works.";
  console.error("Agents did not start", error);
}
