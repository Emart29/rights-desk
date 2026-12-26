# Rights Desk Nigeria

Finds the exact official rule for a bank, electricity, phone network, loan app, shopping or police problem in Nigeria, works out the time limit, and writes the complaint.

- `site/` is the website. It is static and runs in the browser.
- `data/rules.src.json` holds the rules. `tools/build_rulebook.py` checks each quote against the official file in `sources/` and stops if one does not match.
- `site/js/desk.js` works out time limits, warnings and letters in code. The model does not.
- `site/quote-guard.js` checks the quotes in each chat reply and marks any that are not word for word.

Run the tests (needs `pdftotext`):

    python3 tools/build_rulebook.py
    python3 -m pytest -q tests
    node --test tests/desk.test.mjs tests/words.test.mjs

`site/runtime/`, `site/chat-follow.js` and `site/bridge/action-bridge.html` come from cognizant-ai-labs/agentic-web. See `site/runtime/LICENSE.txt`.

## Where the laws come from

Loan app and shopping rules are quoted from the FCCPC's own files. We found no copy of the Police Act 2020 on a government site, so the desk uses PLAC's copy, and its Constitution comes from the Constitute Project. The quoted words of each were compared with a second copy. For the two scanned Acts, `sources/` holds only the quoted pages, and `rules.src.json` records the fingerprint of the full file.

The police rules say what the law requires. The desk never tells a visitor to confront an officer.

## Electricity rules by state

17 states are reported to regulate their own electricity. The desk shows Enugu, Kogi and Anambra visitors their state's own regulations, and Ogun visitors the regulator's official summary. Lagos and Niger have only drafts, so visitors there and in the other states get the national rules with a warning, plus the regulator's contacts where NERC's directory lists them.

The Anambra regulation is a 28 MB scan. `sources/` holds the quoted pages only, and `rules.src.json` records the fingerprint of the full file.

The Barlow typefaces in `site/fonts/` are under the SIL Open Font License (`site/fonts/OFL.txt`).

## Licence

Our code is under the Apache License 2.0 (see `LICENSE`). Copyright 2026 Emmanuel Chinonso Nwanguma. The licence does not cover the official documents in `sources/` or the words quoted from them, which belong to their publishers, or the fonts, which have their own licence.
