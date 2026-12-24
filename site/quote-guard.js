// Reads each finished reply and checks the words in quotation marks against the rulebook.
// It runs in code after the model, so a made-up quote is marked even if every agent missed it.
export class QuoteGuard {
  static start(root, desk) {
    const messages = root.querySelector("#ns-msgs"); if (!messages) return;
    let timer = 0;
    const scan = () => { for (const m of messages.querySelectorAll(".ns-msg.bot:not(.ns-turn-status,.ns-consent,.ns-linker)")) QuoteGuard.mark(m, desk); };
    new MutationObserver((changes) => {
      if (changes.every((c) => c.target.closest?.(".quote-check") || [...c.addedNodes].some((n) => n.classList?.contains("quote-check")))) return;
      clearTimeout(timer); timer = setTimeout(scan, 700);
    }).observe(messages, { childList: true, subtree: true, characterData: true });
  }

  static quotes(text) {
    return [...text.matchAll(/[“"]([^“”"]{20,1200})[”"]/g)].map((m) => m[1]);
  }

  static mark(message, desk) {
    const copy = message.cloneNode(true); copy.querySelectorAll(".quote-check").forEach((n) => n.remove());
    if (/^\s*⚠/.test(copy.textContent)) return; // The page's own error message, not an answer.
    const found = new Set(QuoteGuard.quotes(copy.textContent).filter((q) => !desk.isOwnNote(q)));
    copy.querySelectorAll("blockquote").forEach((b) => { const t = b.textContent.trim().replace(/^[“"]|[”"]$/g, ""); if (t.length >= 20 && !QuoteGuard.quotes(b.textContent).length) found.add(t); });
    const key = [...found].join("|");
    if (message.dataset.checked === key) return;
    message.dataset.checked = key; message.querySelector(":scope > .quote-check")?.remove();
    if (!found.size) return;
    const bad = [...found].filter((q) => !desk.checkQuote(q).found);
    const note = document.createElement("p"); note.className = `quote-check ${bad.length ? "bad" : "good"}`;
    note.textContent = bad.length ? "Not word for word in the official sources, so do not rely on it:"
      : `${found.size === 1 ? "The quote is" : `All ${found.size} quotes are`} word for word in the official source.`;
    for (const quote of bad) { const line = document.createElement("span"); line.className = "bad-quote"; line.textContent = quote; note.append(line); }
    message.append(note);
  }
}
