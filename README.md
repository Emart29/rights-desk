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

## Electricity rules by state

17 states are reported to regulate their own electricity. The desk shows Enugu, Kogi and Anambra visitors their state's own regulations, and Ogun visitors the regulator's official summary. Lagos and Niger have only drafts, so visitors there and in the other states get the national rules with a warning, plus the regulator's contacts where NERC's directory lists them.

The Anambra regulation is a 28 MB scan. `sources/` holds the quoted pages only, and `rules.src.json` records the fingerprint of the full file.

The Barlow typefaces in `site/fonts/` are under the SIL Open Font License (`site/fonts/OFL.txt`).
