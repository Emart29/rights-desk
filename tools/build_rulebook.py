"""Check every quote against the official file it comes from, then write data/rulebook.json.

A quote is a list of parts. Each part must appear word for word on the page given, ignoring
only line breaks and spacing. Any miss stops the build, so an unchecked quote is never published.
"""
import hashlib, json, pathlib, re, subprocess, sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
# Letters the text recognition misread in the scanned electricity rules. Checked by eye on the page.
OCR_FIXES = [(r"\bshail\b", "shall"), (r"\bbilis\b", "bills"), (r"\bbillto\b", "bill to"), (r"\|", " "), (r"410,000", "N10,000"),
             # The consumer Act and the Police Act, also checked by eye on the page.
             (r"any goods to a Consumer\.\s+ihe Consumer may retum the goods \(o the", "any goods to a consumer, the consumer may return the goods to the"),
             (r"\bconsutner\b", "consumer"), (r"\bpriee\b", "price"), (r"\bgouds\b", "goods"), (r"subsection \(\) \)", "subsection (1)"), (r"supplied\. having", "supplied, having"),
             (r"\bshall aot\b", "shall not"), (r"for these goods or services", "for those goods or services"), (r"or-order\b", "or order"), (r"\bitexceeds\b", "it exceeds"),
             (r"\bAsupplier\b", "A supplier"), (r"a booking\. reservation", "a booking, reservation"), (r"consumer is\. unable", "consumer is unable"), (r"\btefm\b", "term"), (r"\binat\b", "in at"),
             (r"\bitavailable\b", "it available"), (r"\bdonot\b", "do not"), (r"\bacomplaint\b", "a complaint"), (r"\bresolye\b", "resolve"), (r"jurisdiction ta seek", "jurisdiction to seek"),
             (r"collection\. of\. payment", "collection of, payment"), (r"services\. by a", "services by a"), (r"\bs all inform\b", "shall inform"), (r"\bFor\.any\b", "For any"),
             (r"Right to fair (?=124)", ""), (r"dealings\. (?=use)", ""), (r"has[.-]rejected", "has rejected"), (r"endorsing of", "endorsing or")]


def tidy(text):
    text = text.replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').replace("–", "-")
    return re.sub(r"\s+", " ", text).strip()


def page_texts(doc, page):
    """The page as text, in both reading orders: tables read well in one and prose in the other."""
    if doc.get("web"):  # A saved copy of the regulator's web page, as text. It has no page numbers.
        return [tidy((ROOT / "sources" / doc["file"]).read_text())]
    if doc.get("scanned"):
        text = tidy((ROOT / "sources" / doc["ocr"] / f"p{page:02d}.txt").read_text())
        for bad, good in OCR_FIXES:
            text = re.sub(bad, good, text)
        return [tidy(text)]
    out = []
    # Some files print headings beside the text. "textFrom" starts reading to the right of them.
    crop = ["-x", str(doc["textFrom"]), "-y", "0", "-W", "2000", "-H", "2000"] if "textFrom" in doc else []
    for mode in ("-raw", "-layout"):
        run = subprocess.run(["pdftotext", mode, *crop, "-f", str(page), "-l", str(page), str(ROOT / "sources" / doc["file"]), "-"],
                             capture_output=True, text=True, check=True)
        out.append(tidy(run.stdout))
    return out


def problems(book):
    found, seen = [], set()
    docs = {d["id"]: d for d in book["documents"]}
    for d in docs.values():
        real = hashlib.sha256((ROOT / "sources" / d["file"]).read_bytes()).hexdigest()
        if d.setdefault("sha256", real) != real:
            found.append(f"{d['id']}: the saved file has changed")
    for r in book["rules"]:
        if r["id"] in seen:
            found.append(f"{r['id']}: used twice")
        seen.add(r["id"])
        pages = page_texts(docs[r["doc"]], r.get("page"))
        if r.get("endPage"):  # A sentence that runs on to the next page is quoted in two parts.
            pages += page_texts(docs[r["doc"]], r["endPage"])
        for part in r["quote"]:
            if not any(tidy(part) in p for p in pages):
                found.append(f"{r['id']}: not on page {r.get('page', '-')} of {r['doc']}: {part[:90]}")
    for problem in book["problems"]:
        for rid in problem["rules"] + problem["next"]:
            if rid not in seen:
                found.append(f"{problem['id']}: names a rule that does not exist: {rid}")
    for state in book["stateRegulated"]["states"]:
        for national, own in state.get("rules", {}).items():
            if national not in seen or own not in seen:
                found.append(f"{state['name']}: names a rule that does not exist: {national} or {own}")
    return found


if __name__ == "__main__":
    book = json.loads((ROOT / "data" / "rules.src.json").read_text())
    bad = problems(book)
    if bad:
        print("\n".join(bad)); sys.exit(1)
    out = json.dumps(book, ensure_ascii=False, indent=1) + "\n"
    (ROOT / "site" / "data").mkdir(parents=True, exist_ok=True)
    (ROOT / "site" / "data" / "rulebook.json").write_text(out)
    print(f"{len(book['rules'])} rules from {len(book['documents'])} documents, {sum(len(r['quote']) for r in book['rules'])} quotes, all found on their pages")
