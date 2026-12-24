# Rights Desk Nigeria

Finds the exact official rule for a bank, electricity or phone network problem in Nigeria, works out the time limit, and writes the complaint.

- `site/` is the website. It is static and runs in the browser.
- `data/rules.src.json` holds the rules. `tools/build_rulebook.py` checks each quote against the official file in `sources/` and stops if one does not match.
- `site/js/desk.js` works out time limits, warnings and letters in code. The model does not.
- `site/quote-guard.js` checks the quotes in each chat reply and marks any that are not word for word.

Run the tests (needs `pdftotext`):

    python3 tools/build_rulebook.py
    python3 -m pytest -q tests
    node --test tests/desk.test.mjs

`site/runtime/`, `site/chat-follow.js` and `site/bridge/action-bridge.html` come from cognizant-ai-labs/agentic-web. See `site/runtime/LICENSE.txt`.
