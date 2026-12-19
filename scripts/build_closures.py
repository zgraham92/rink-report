#!/usr/bin/env python3
"""Build site/data/closures.json: City of Toronto rink closures and service alerts.

Source: the live feed behind the City's "Ice Rink Closures & Service Alerts"
page (https://www.toronto.ca/data/parks/live/skate.json). It lists only rinks
with a closure or a notice. Its LocationID is the same "Location ID" that
build_data.py uses for rink ids, so the app can match them directly.

The City's site doesn't let other websites read the feed from a browser, so the
publish workflow copies it into the site every half hour instead.

Standard library only. Run from the repository root:

    python3 scripts/build_closures.py
"""

import datetime as dt
import json
import re
import sys
import urllib.request
from pathlib import Path

FEED = "https://www.toronto.ca/data/parks/live/skate.json"
PAGE = ("https://www.toronto.ca/explore-enjoy/parks-recreation/places-spaces/"
        "parks-recreation-service-alerts/outdoor-rink-closures-service-alerts/")
USER_AGENT = "rink-report/1.0 (City of Toronto skating schedules)"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "closures.json"

# The City's Status: 0 means closed. Anything else is open with a notice (for example a broken elevator).
CLOSED = 0
# Plain names for the part of a location the notice is about (the end of AssetName).
PARTS = [
    (r"skate trail|skating trail", "Skating trail"),
    (r"indoor", "Indoor rink"),
    (r"outdoor|artificial ice", "Outdoor rink"),
]


def clean(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def part_of(asset_name):
    tail = clean(asset_name).rsplit(" - ", 1)[-1]
    low = tail.lower()
    for pattern, label in PARTS:
        if re.search(pattern, low):
            return label
    return tail or "Rink"


def same_words(a, b):
    def norm(s):
        return re.sub(r"[^a-z]+", "", s.lower())
    return norm(a) == norm(b)


def parse(payload):
    """Turn the City's feed into a short list for the app, newest notice first."""
    out = []
    for a in payload.get("assets") or []:
        lid = clean(a.get("LocationID"))
        if not lid:
            continue
        reason = clean(a.get("Reason"))
        note = clean(a.get("Comments"))
        if note and reason and same_words(note, reason):
            note = ""
        posted = clean(a.get("PostedDate"))
        m = re.match(r"(\d{4}-\d{2}-\d{2})[ T](\d{2}:\d{2})", posted)
        out.append({
            "id": lid,
            "part": part_of(a.get("AssetName")),
            "closed": a.get("Status") == CLOSED,
            "reason": reason or None,
            "note": note or None,
            "posted": f"{m.group(1)}T{m.group(2)}" if m else None,  # Toronto time
        })
    out.sort(key=lambda c: c["posted"] or "", reverse=True)
    return out


def main():
    req = urllib.request.Request(FEED, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
    with urllib.request.urlopen(req, timeout=60) as res:
        payload = json.loads(res.read().decode("utf-8"))
    if not isinstance(payload, dict) or "assets" not in payload:
        raise SystemExit("The City's closures feed looked different than expected; keeping the last copy.")
    closures = parse(payload)
    generated = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"generated": generated, "page": PAGE, "closures": closures},
                              ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}: {sum(c['closed'] for c in closures)} closed, "
          f"{sum(not c['closed'] for c in closures)} notices")


if __name__ == "__main__":
    sys.exit(main())
