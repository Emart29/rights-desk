import copy, json, pathlib, sys
ROOT = pathlib.Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "tools"))
import build_rulebook as b

BOOK = json.loads((ROOT / "data" / "rules.src.json").read_text())

def test_every_quote_is_on_its_page():
    assert b.problems(copy.deepcopy(BOOK)) == []

def test_one_changed_number_is_refused():
    book = copy.deepcopy(BOOK)
    rule = next(r for r in book["rules"] if r["id"] == "atm-other-bank")
    rule["quote"][0] = rule["quote"][0].replace("48", "24")
    assert any("atm-other-bank" in p for p in b.problems(book))

def test_a_changed_source_file_is_refused():
    book = copy.deepcopy(BOOK)
    book["documents"][0]["sha256"] = "0" * 64
    assert any("has changed" in p for p in b.problems(book))

def test_the_published_rulebook_is_current():
    assert json.loads((ROOT / "site" / "data" / "rulebook.json").read_text()) == BOOK
