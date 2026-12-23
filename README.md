# RegistrarWatch

Compare selected quarterly measurements of reported phishing across generic top-level domain registrars. [Open RegistrarWatch on CoolCode](https://coolcode.ca/registrarwatch/).

<!-- coolcode:guide -->
Try Tucows and easyDNS to compare reported phishing domains per 10,000 managed domains on one scale. Choose any two of 40 tracked registrar IDs, or open an original Interisle CSV locally for more names. Open the domain endings to compare registration counts or each company’s share of an ending. Follow an ending into Domain Sales or Domain Market Almanac. The registrar reports exclude .ca.
<!-- /coolcode:guide -->

Use **Older** and **Newer** to move between available reporting periods.
With one or two registrars selected, the summary compares each rate per
10,000 managed domains with the same IANA ID in the preceding available
period. A missing row is left unmeasured. The change is an absolute
difference in rates. The ICANN ending breakdown has its own observation date.

## Source and coverage

Interisle Consulting Group publishes quarterly aggregate registrar tables through its [Cybercrime Information Center](https://www.cybercrimeinfocenter.org/records-repository). The built-in comparison follows 40 selected IANA IDs across quarters regardless of rank. It includes the original eight plus providers such as easyDNS, WHC, Cloudflare, Porkbun, Amazon, Squarespace and Wix. Some brands use multiple IDs. Each stays separate. A missing observation means there is no loaded figure for that quarter. To explore the full table, download the linked publisher CSV and import it locally. The browser verifies the SHA-256 against the original download and associates the file with its reporting period. Reloading clears imported data. Each quarter links to its original CSV. The source measurements are global. Search terms stay in the browser. Selecting registrars or a reporting period adds their public IDs or date to the URL. A comparison link reproduces the built-in history. Importing a CSV hides that link until reload because the imported rows are local. The two series share a scale from zero to their largest loaded rate. Use the reporting period selector to change the summary and the browse table.

The archive starts in February 2025. Each quarter keeps the registrar's published name for that period. History joins observations by IANA ID, and excludes the reserved registry-operator IDs 9998 and 9999. Totals cover the loaded cohort or imported table before filtering. Use the publisher's [methodology](https://interisle.net/research-methodology) and source CSV when comparing against other datasets. Coverage depends on feeds and inclusion criteria. For example, the May–July 2026 published comparison covers registrars with at least 30,000 domains managed and 25 reported phishing domains.

A domain can reappear in successive quarters. Compromised sites also count as phishing domains. The data supplies no case-level geography, victim counts, complaints to an authority or registrar mitigation times. The adjacent [AbusePulse](https://coolcode.ca/abusepulse/) and [ATIP Explorer](https://coolcode.ca/atip/) support research on those questions.

## Domain endings

ICANN monthly registry transaction reports give the total domains under each IANA ID. Each ending links to its CSV. Shares divide that count by the registry total across all IDs. Missing rows stay blank. The selection excludes country codes and cannot reproduce the quarterly denominator. Market links compare the ending with .ca across registrars. They do not attribute sales to a company.

The existing refresh tries the next common month with `python3 scripts/portfolio.py --advance`. To rebuild a specific edition run `python3 scripts/portfolio.py 2026-08`. The displayed month belongs to this separate series.

## Refresh and build

The refresh workflow checks the publisher on the 7th and 21st of each month. A changed snapshot is tested and committed before dispatching the normal Pages workflow. Run `python3 scripts/refresh.py` to discover new complete quarters, check their structure, and update the checked-in measurements when the source changes. The snapshot date is the last content change. `data/index.json.checked_at` records every successful source check, including unchanged quarters; it is the watchdog freshness field. For older captures without that field, the offline build uses the known content-change day at midnight UTC, never the current build time. The static build requires no credentials or network. A missing or malformed source aborts the refresh before replacing the candidate data.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m http.server --directory dist 8000
```

The Pages workflow tests the app in Chromium and deploys the built project on a push to main. Run the local browser checks with `python3 tests/browser_smoke.py` after installing Playwright and Chromium. Optionally set `CHROMIUM_PATH` to a local Chromium executable.

<!-- schedule-reliability -->
## Schedule reliability

GitHub Actions schedules refreshes through [refresh.yml](.github/workflows/refresh.yml). GitHub can disable public schedules after 60 days of inactivity. The weekly [schedule guard](.github/workflows/schedule-guard.yml) asks GitHub to keep the listed workflows and the guard itself enabled. It can restore workflows disabled for inactivity, respects manual disables and never collects data.

The [CoolCode VPS watchdog](https://github.com/jsdyer/jsdyer.github.io/tree/main/services/refresh-watchdog) checks the central registry every five minutes. With GitHub App access, it can request an overdue run through GitHub Actions after a grace period. A dispatch alone does not confirm publication. Compare the [run history](https://github.com/jsdyer/registrarwatch/actions) with the [published freshness data](https://coolcode.ca/registrarwatch/data/index.json).
<!-- /schedule-reliability -->
