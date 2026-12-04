"""Run python3 scripts/portfolio.py YYYY-MM for a complete ICANN reporting month.

Each share uses the registry's full total-domains column for that ending.
Only listed comparison IDs enter counts. An explicit zero survives, absence
means unreported. Registry rows outside the comparison still enter the total.
"""

import argparse
import csv
from datetime import date, datetime, timezone
import hashlib
import json
from urllib.error import HTTPError
from io import StringIO

if __package__:
    from .refresh import COMPARISON_IDS, OUTPUT, read_url, save_json
else:
    from refresh import COMPARISON_IDS, OUTPUT, read_url, save_json


EXTENSIONS = "com net org xyz info shop online store site biz dev".split()


def source_url(tld, month):
    stamp = date.fromisoformat(month + "-01").strftime("%Y%m")
    return f"https://www.icann.org/sites/default/files/mrr/{tld}/{tld}-transactions-{stamp}-en.csv"


def number(value):
    if not value.isascii() or not value.isdecimal():
        raise ValueError(f"Expected nonnegative integer, got {value!r}")
    return int(value)


def parse(raw):
    rows = csv.reader(StringIO(raw.decode("utf-8-sig")), strict=True)
    header = next(rows, [])
    if header[:3] != ["registrar-name", "iana-id", "total-domains"]:
        raise ValueError("Unexpected ICANN transaction header")
    values = {}
    total = None
    for row in rows:
        if len(row) != len(header) or total is not None:
            raise ValueError(f"Malformed row or data after totals at line {rows.line_num}")
        name, identifier, domains = (s.strip() for s in row[:3])
        if name == "Totals" and not identifier:
            total = number(domains)
            continue
        key = number(identifier)
        if not name or not key or key in values:
            raise ValueError(f"Invalid or duplicate registrar at line {rows.line_num}")
        values[key] = number(domains)
    if not total or total != sum(values.values()):
        raise ValueError("Registry total missing, empty or inconsistent with registrar rows")
    counts = {str(k): values[k] for k in sorted(COMPARISON_IDS & values.keys())}
    if not counts:
        raise ValueError("No tracked registrars in this report")
    return total, counts


def collect(month):
    extensions = []
    for tld in EXTENSIONS:
        source = source_url(tld, month)
        raw = read_url(source)
        try:
            total, counts = parse(raw)
        except (ValueError, csv.Error) as error:
            raise ValueError(f"{source} failed validation: {error}") from error
        extensions.append(dict(tld=tld, source=source, sha256=hashlib.sha256(raw).hexdigest(),
                               total=total, counts=counts))
    covered = {int(key) for entry in extensions for key in entry["counts"]}
    if covered != COMPARISON_IDS:
        raise ValueError(f"Check registrars missing across all endings: {sorted(COMPARISON_IDS - covered)}")
    return dict(month=month, checked_at=datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                extensions=extensions)


def refresh(month=None):
    path = OUTPUT / "portfolio.json"
    advance = month is None
    if advance:
        previous = json.loads(path.read_text(encoding="utf-8"))["month"]
        start = date.fromisoformat(previous + "-01")
        month = date(start.year + start.month // 12, start.month % 12 + 1, 1).strftime("%Y-%m")
    try:
        edition = collect(month)
    except HTTPError as error:
        if advance and error.code == 404:
            print(f"ICANN {month} pending (404 at {error.url}). Keeping {previous}.")
            return
        raise
    OUTPUT.mkdir(parents=True, exist_ok=True)
    save_json(path, edition)
    print(f"Saved ICANN reports for {month}.")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    choice = parser.add_mutually_exclusive_group(required=True)
    choice.add_argument("month", metavar="YYYY-MM", nargs="?")
    choice.add_argument("--advance", action="store_true", help="Try the month after the saved edition")
    refresh(parser.parse_args().month)
