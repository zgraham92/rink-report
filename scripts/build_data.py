#!/usr/bin/env python3
"""Build site/data/rinks.json and site/data/sessions.json for Skate Scout.

Source: City of Toronto Open Data, "Registered Programs and Drop In Courses
Offering" (Drop-in.csv, Locations.csv, Facilities.csv) plus "Parks and
Recreation Facilities" for map coordinates. Contains information licensed
under the Open Government Licence - Toronto.

Keeps only skating sessions (leisure skate, shinny and pick-up hockey,
figure skating, ringette) for the next DAYS_AHEAD days.

Standard library only. Run from the repository root:

    python3 scripts/build_data.py
"""

import csv
import datetime as dt
import io
import json
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

CKAN = "https://ckan0.cf.opendata.inter.prod-toronto.ca/api/3/action"
PROGRAMS_PACKAGE = "registered-programs-and-drop-in-courses-offering"
GEOMETRY_PACKAGE = "parks-and-recreation-facilities"
USER_AGENT = "skate-scout/1.0 (City of Toronto skating schedules)"

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data"
DAYS_AHEAD = 14
WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

# Order matters: the first matching rule wins.
KIND_RULES = [
    (r"\bball hockey\b|skateboard|roller", None),  # not ice
    (r"^shinny|pick[ -]?up hockey|\bshinny\b", "shinny"),
    (r"figure skat", "figure"),
    (r"ringette", "ringette"),
    (r"leisure skate|^skate|skating", "leisure"),
]
TAG_RULES = [
    ("older adult", "Older adults"),
    ("early years", "Early years"),
    ("caregiver", "With caregiver"),
    ("family", "Family"),
    ("women", "Women"),
    ("girls", "Girls"),
    ("youth", "Youth"),
    ("pride", "Pride"),
    ("adapted", "Adapted"),
]
# City facility names (Facilities.csv) that are worth knowing about before you go.
AMENITY_RULES = [
    ("washroom", ("Washroom Facility",)),
    ("change", ("Change Room Facility", "Dressing Room")),
    ("house", ("Fieldhouse",)),
    ("parking", ("Parking Lot",)),
    ("trail", ("Skate Trail",)),
    ("proshop", ("ProShop",)),
    # The owner asked for these. They show up only for locations where the City lists one.
    ("rental", ("Skate Rental", "Equipment Rental")),
    ("snack", ("Snack Bar", "Concession", "Canteen", "Cafe", "Caf\u00e9", "Food Kiosk")),
]


# ---------- helpers ----------

def clean(value):
    if value is None:
        return None
    value = str(value).strip()
    return None if value in ("", "None", "none", "N/A", "nan") else value


def to_int(value):
    value = clean(value)
    if value is None:
        return None
    try:
        return int(float(value))
    except ValueError:
        return None


def kind_of(title, section=""):
    text = (title or "").lower()
    for pattern, kind in KIND_RULES:
        if re.search(pattern, text):
            return kind
    if (section or "").lower().startswith("skat"):
        return "leisure"
    return None


def tags_of(title):
    text = (title or "").lower()
    tags = []
    for needle, label in TAG_RULES:
        if needle in text and label not in tags:
            # "Older adult" also contains "adult"; "youth" inside "early years" is fine.
            tags.append(label)
    return tags


def rink_type(facility_names, name=""):
    names = " | ".join(facility_names).lower()
    outdoor = "outdoor rink" in names or "skating trail" in names or "skate trail" in names
    indoor = "indoor rink" in names or "arena" in names
    if outdoor and indoor:
        return "both"
    if outdoor:
        return "outdoor"
    if indoor:
        return "indoor"
    # Skating with no rink listed: City arenas always list an indoor rink, so this is
    # almost always a park, square or trail rink.
    return "indoor" if re.search(r"arena|gardens", (name or "").lower()) else "outdoor"


def amenities_of(facility_names, accessibility=None):
    """Short keys for the useful facilities at a location, in a fixed order."""
    # Part of a name is enough ("Snack Bar - Upper Level" counts as a snack bar).
    names = [n.lower() for n in facility_names]
    out = [key for key, wanted in AMENITY_RULES if any(w.lower() in n for w in wanted for n in names)]
    access = (clean(accessibility) or "").lower()
    if access.startswith("fully"):
        out.append("accessible")
    elif access.startswith("partial"):
        out.append("partacc")
    return out


def expand_dates(first, last, weekday_name, start, end):
    """Dates from first to last (inclusive) that fall on weekday_name, clipped to start..end."""
    if first is None:
        return
    last = last or first
    weekday = WEEKDAYS.index(weekday_name) if weekday_name in WEEKDAYS else None
    day = max(first, start)
    stop = min(last, end)
    while day <= stop:
        if weekday is None or first == last or day.weekday() == weekday:
            yield day
        day += dt.timedelta(days=1)


def parse_date(value):
    value = clean(value)
    if not value:
        return None
    try:
        return dt.date.fromisoformat(value[:10])
    except ValueError:
        return None


def hhmm(hour, minute):
    h, m = to_int(hour), to_int(minute) or 0
    if h is None:
        return None
    return f"{h:02d}:{m:02d}"


def address_of(loc):
    number = (clean(loc.get("Street No")) or "") + (clean(loc.get("Street No Suffix")) or "")
    parts = [number, clean(loc.get("Street Name")), clean(loc.get("Street Type")), clean(loc.get("Street Direction"))]
    return " ".join(p for p in parts if p) or None


def district_of(loc):
    d = clean(loc.get("District"))
    return "Toronto and East York" if d == "Toronto East York" else d


def toronto_today():
    try:
        from zoneinfo import ZoneInfo
        return dt.datetime.now(ZoneInfo("America/Toronto")).date()
    except Exception:
        return (dt.datetime.now(dt.timezone.utc) - dt.timedelta(hours=5)).date()


# ---------- build ----------

def build(dropin_rows, location_rows, facility_rows, coords, today, previous_rinks=None):
    """Return (rinks payload, sessions payload) from raw City rows."""
    end = today + dt.timedelta(days=DAYS_AHEAD - 1)
    activities = {}
    sessions = set()
    for row in dropin_rows:
        title = clean(row.get("Course Title"))
        loc_id = clean(row.get("Location ID"))
        if not title or not loc_id:
            continue
        kind = kind_of(title, clean(row.get("Section")) or "")
        if not kind:
            continue
        start, finish = hhmm(row.get("Start Hour"), row.get("Start Minute")), hhmm(row.get("End Hour"), row.get("End Min"))
        if not start or not finish:
            continue
        amin, amax = to_int(row.get("Age Min")), to_int(row.get("Age Max"))
        for day in expand_dates(parse_date(row.get("First Date")), parse_date(row.get("Last Date")),
                                clean(row.get("DayOftheWeek")), today, end):
            activities.setdefault(title, kind)
            sessions.add((title, loc_id, day.isoformat(), start, finish, amin, amax))

    titles = sorted(activities)
    index = {t: i for i, t in enumerate(titles)}
    acts = [{"name": t, "kind": activities[t], "tags": tags_of(t), "unsup": "unsupervised" in t.lower()} for t in titles]
    rows = sorted(([index[t], l, d, s, e, a, b] for t, l, d, s, e, a, b in sessions),
                  key=lambda r: (r[2], r[3], r[4], r[1], r[0]))

    locs = {clean(r.get("Location ID")): r for r in location_rows}
    facilities = {}
    for r in facility_rows:
        name = clean(r.get("Facility Type (Display Name)")) or clean(r.get("Facility Type"))
        lid = clean(r.get("Location ID"))
        if name and lid:
            facilities.setdefault(lid, set()).add(name)
    previous = previous_rinks or {}

    rinks = []
    for lid in sorted({r[1] for r in rows}, key=lambda x: (len(x), x)):
        loc = locs.get(lid, {})
        point = coords.get(lid) or (previous.get(lid, {}).get("lat"), previous.get(lid, {}).get("lng"))
        fac = sorted(facilities.get(lid, ()))
        name = clean(loc.get("Location Name")) or previous.get(lid, {}).get("name") or f"Location {lid}"
        rtype = rink_type(fac, name) if (fac or loc) else previous.get(lid, {}).get("type", rink_type([], name))
        rinks.append({
            "id": lid,
            "name": name,
            "address": address_of(loc) or previous.get(lid, {}).get("address"),
            "district": district_of(loc) or previous.get(lid, {}).get("district"),
            "lat": point[0] if point else None,
            "lng": point[1] if point else None,
            "type": rtype,
            "ttc": clean(loc.get("TTC Information")) or previous.get(lid, {}).get("ttc"),
            "amen": (amenities_of(fac, loc.get("Accessibility")) if (fac or loc)
                     else previous.get(lid, {}).get("amen", [])),
        })
    return rinks, acts, rows


# ---------- download ----------

def fetch(url, params=None):
    if params:
        url += "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=300) as r:
        return r.read()


def resource_url(package, match):
    payload = json.loads(fetch(f"{CKAN}/package_show", {"id": package}))
    for res in payload["result"]["resources"]:
        if match(res):
            return res["url"]
    raise SystemExit(f"No matching resource in {package}")


def download_csv(package, match):
    data = fetch(resource_url(package, match)).decode("utf-8-sig")
    return list(csv.DictReader(io.StringIO(data)))


def named(name):
    return lambda res: (res.get("name") or "").lower() == name.lower()


def coordinates(rows):
    out = {}
    for row in rows:
        lid = clean(row.get("LOCATIONID") or row.get("Location ID"))
        if not lid or lid in out:
            continue
        try:
            geom = json.loads(row["geometry"])
        except (KeyError, ValueError, TypeError):
            continue
        pts = geom.get("coordinates") or []
        if geom.get("type") == "Point":
            pts = [pts]
        while pts and isinstance(pts[0], list) and pts[0] and isinstance(pts[0][0], list):
            pts = pts[0]
        if pts and len(pts[0]) >= 2:
            out[lid] = (round(pts[0][1], 6), round(pts[0][0], 6))
    return out


def write(path, payload):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(payload, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {path.relative_to(ROOT)} ({path.stat().st_size // 1024} KB)")


def main():
    today = toronto_today()
    generated = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")

    dropin = download_csv(PROGRAMS_PACKAGE, named("Drop-in.csv"))
    locations = download_csv(PROGRAMS_PACKAGE, named("Locations.csv"))
    facilities = download_csv(PROGRAMS_PACKAGE, named("Facilities.csv"))
    try:
        geometry = download_csv(GEOMETRY_PACKAGE,
                                lambda r: (r.get("format") or "").upper() == "CSV" and "4326" in (r.get("name") or ""))
    except Exception as err:  # coordinates are nice to have; keep going
        print("Coordinates download failed:", err)
        geometry = []

    previous = {}
    try:
        previous = {r["id"]: r for r in json.loads((OUT / "rinks.json").read_text("utf-8"))["rinks"]}
    except Exception:
        pass

    rinks, acts, rows = build(dropin, locations, facilities, coordinates(geometry), today, previous)
    if not rows:
        raise SystemExit("No skating sessions found; keeping the existing data.")

    write(OUT / "rinks.json", {"generated": generated, "rinks": rinks})
    write(OUT / "sessions.json", {"generated": generated, "from": today.isoformat(), "activities": acts, "sessions": rows})
    missing = sum(1 for r in rinks if r["lat"] is None)
    print(f"{len(rows)} sessions, {len(acts)} activity names, {len(rinks)} rinks ({missing} without coordinates)")


if __name__ == "__main__":
    sys.exit(main())
