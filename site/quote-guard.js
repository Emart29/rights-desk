// Reads each finished reply and checks the words in quotation marks against the rulebook.
// It runs in code after the model, so a made-up quote is marked even if every agent missed it.
import { AnswerCheck } from "./answer-check.js";
import { Desk } from "./js/desk.js";

export class QuoteGuard {
  static start(root, desk) {
    const messages = root.querySelector("#ns-msgs"); if (!messages) return;
    let timer = 0;
    const scan = () => { for (const m of messages.querySelectorAll(".ns-msg.bot:not(.ns-turn-status,.ns-consent,.ns-linker)")) QuoteGuard.mark(m, desk); };
    new MutationObserver((changes) => {
      if (changes.every((c) => c.target.closest?.(".quote-check,.from-rulebook") || [...c.addedNodes].some((n) => n.matches?.(".quote-check,.from-rulebook")))) return;
      clearTimeout(timer); timer = setTimeout(scan, 700);
    }).observe(messages, { childList: true, subtree: true, characterData: true });
  }

  static quotes(text) {
    const plain = text.replace(/\\+(?=[“”"])/g, "").replace(/"{2,}/g, '"'); // Some models write \" or "" around a quote.
    return [...plain.matchAll(/[“"]([^“”"]{1,1200})[”"]/g)].map((m) => m[1]).filter((q) => q.length >= 20); // Short ones are matched too, so the marks stay in pairs.
  }

  static mark(message, desk) {
    const copy = message.cloneNode(true); copy.querySelectorAll(".quote-check,.from-rulebook").forEach((n) => n.remove());
    if (/^\s*⚠/.test(copy.textContent)) return; // The page's own error message, not an answer.
    const quoted = QuoteGuard.quotes(copy.textContent).filter((q) => !Desk.aboutLetter(q));
    const ours = [...new Set(quoted.filter((q) => desk.isOwnNote(q) && !desk.isTitle(q)))];
    const found = new Set(quoted.filter((q) => !desk.isOwnNote(q)));
    copy.querySelectorAll("blockquote").forEach((b) => { const t = b.textContent.trim().replace(/^[“"]|[”"]$/g, ""); if (t.length >= 20 && !QuoteGuard.quotes(b.textContent).length) found.add(t); });
    const key = [...found, ...ours, copy.textContent.length].join("|");
    if (message.dataset.checked === key) return;
    message.dataset.checked = key; message.querySelectorAll(":scope > .quote-check,:scope > .from-rulebook").forEach((n) => n.remove());
    const bad = [...found].filter((q) => !desk.checkQuote(q).found);
    const extra = AnswerCheck.box(message, copy.textContent, found.size > bad.length, desk);
    if (!found.size && !ours.length) { if (extra) message.append(extra); return; }
    const note = document.createElement("p"); note.className = `quote-check ${bad.length || !found.size ? "bad" : "good"}`;
    note.textContent = bad.length ? "Not word for word in the official sources, so do not rely on it:"
      : !found.size ? "" : `${found.size === 1 ? "The quote is" : `All ${found.size} quotes are`} word for word in the official source.`;
    for (const quote of bad) { const line = document.createElement("span"); line.className = "bad-quote"; line.textContent = quote; note.append(line); }
    if (ours.length) {
      const own = document.createElement("span"); own.className = "own-words"; own.textContent = "These are this desk's own words of advice, not the words of a law:"; note.append(own);
      for (const quote of ours) { const line = document.createElement("span"); line.className = "bad-quote"; line.textContent = quote; note.append(line); }
    }
    message.append(note); if (extra) message.append(extra);
  }
}
