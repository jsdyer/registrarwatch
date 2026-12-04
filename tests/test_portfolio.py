import json
import unittest
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.error import HTTPError
from unittest.mock import patch

from scripts import portfolio


HEADER = b'registrar-name,iana-id,total-domains\r\n'
ROWS = b'"A, Inc",69,0\nB,2,10\nOther,77777,90\nTotals,,100\n'


class PortfolioTests(unittest.TestCase):
    def test_full_denominator_and_missing_distinct_from_zero(self):
        self.assertEqual(portfolio.parse(HEADER + ROWS), (100, {"2": 10, "69": 0}))

    def test_invalid_reports(self):
        for raw in (b"<html>unavailable</html>", HEADER, HEADER + ROWS.split(b"Totals")[0],
                    HEADER + ROWS.replace(b"100", b"99"), HEADER + ROWS.replace(b"69", b"2"),
                    HEADER + ROWS.replace(b",0", b",-1"), HEADER + ROWS.replace(b",0", b","),
                    HEADER + ROWS + b"Extra,99,0\n", HEADER + b"Other,77777,1\nTotals,,1\n"):
            with self.subTest(raw=raw), self.assertRaises(ValueError):
                portfolio.parse(raw)

    def test_missing_across_all_reports_requires_review(self):
        with patch.object(portfolio, "read_url", return_value=HEADER + ROWS):
            with self.assertRaisesRegex(ValueError, "missing across all"):
                portfolio.collect("2026-08")

    def test_published_edition(self):
        edition = json.loads((portfolio.OUTPUT / "portfolio.json").read_text())
        self.assertEqual([e["tld"] for e in edition["extensions"]], portfolio.EXTENSIONS)
        seen = set()
        for entry in edition["extensions"]:
            self.assertEqual(entry["source"], portfolio.source_url(entry["tld"], edition["month"]))
            self.assertRegex(entry["sha256"], r"^[a-f0-9]{64}$")
            self.assertTrue(entry["counts"])
            self.assertTrue(all(type(n) is int and n >= 0 for n in entry["counts"].values()))
            self.assertGreaterEqual(entry["total"], sum(entry["counts"].values()))
            seen.update(map(int, entry["counts"]))
        self.assertEqual(seen, portfolio.COMPARISON_IDS)

    def test_advance_waits_for_404_only_and_keeps_last_edition(self):
        with TemporaryDirectory() as folder, patch.object(portfolio, "OUTPUT", Path(folder)):
            path = Path(folder) / "portfolio.json"
            old = '{"month":"2025-12"}'
            path.write_text(old)
            pending = HTTPError("https://example.org/", 404, "pending", {}, None)
            with patch.object(portfolio, "collect", side_effect=pending) as collect:
                portfolio.refresh()
                collect.assert_called_once_with("2026-01")
                with self.assertRaises(HTTPError):
                    portfolio.refresh("2026-01")
            for error in (HTTPError("https://example.org/", 503, "down", {}, None), ValueError("bad CSV")):
                with patch.object(portfolio, "collect", side_effect=error), self.assertRaises(type(error)):
                    portfolio.refresh()
            self.assertEqual(path.read_text(), old)
            with patch.object(portfolio, "collect", return_value={"month": "2026-01"}):
                portfolio.refresh()
            self.assertEqual(json.loads(path.read_text())["month"], "2026-01")
