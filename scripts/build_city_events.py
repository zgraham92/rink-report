#!/usr/bin/env python3
"""Build site/data/city_events.json: skating events from the City of Toronto's events calendar.

Source: the data behind the City's Festivals & Events Calendar
(https://www.toronto.ca/explore-enjoy/festivals-events/festivals-events-calendar/), read from
https://secure.toronto.ca/c3api_data/v2/DataAccess.svc/festivals_events/events. The old Open Data
"Festivals & Events" feed was retired in 2026; this is what the City's calendar page itself reads.

Each row there is one date of one event. We keep the next 60 days, pick the skating events (the
name or description talks about skating, or the name mentions a rink, hockey or curling), and
group each event's dates together. Each date is [start, end or null], in Toronto time with its offset. Events held at one of our rinks get that rink's id, so the app
can link to it.

The City's site doesn't let other websites read it from a browser, so the publish workflow copies
it into the site every half hour instead (like build_closures.py).

Standard library only. Run from the repository root:

    python3 scripts/build_city_events.py
"""

import datetime as dt
import json
import math
import re
import sys
import urllib.parse
import urllib.request
from pathlib import Path

API = "https://secure.toronto.ca/c3api_data/v2/DataAccess.svc/festivals_events/events"
PAGE = "https://www.toronto.ca/explore-enjoy/festivals-events/festivals-events-calendar/"
USER_AGENT = "rink-report/1.0 (City of Toronto skating schedules)"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "site" / "data" / "city_events.json"
RINKS = ROOT / "site" / "data" / "rinks.json"
TORONTO = dt.timezone(dt.timedelta(hours=-5))  # only used to pick "today"; the rows carry their own offsets
DAYS_AHEAD = 60
FIELDS = ("submission_id,event_name,calendar_date,event_category,short_description,event_description,"
          "event_locations,event_website,ticket_website,event_status,free_event")
RINK_NEAR_M = 250  # an event this close to one of our rinks is taken to be at that rink

SKATING_WORDS = re.compile(r"\bskat", re.I)
RINK_NAME_WORDS = re.compile(r"\brinks?\b|hockey|curling", re.I)


def clean(s):
    return re.sub(r"\s+", " ", str(s or "")).strip()


def is_skating(row):
    name = row.get("event_name") or ""
    if SKATING_WORDS.search(name) or RINK_NAME_WORDS.search(name):
        return True
    return bool(SKATING_WORDS.search(row.get("short_description") or "")
                or SKATING_WORDS.search(row.get("event_description") or ""))


def short_text(s, limit=140):
    s = clean(s)
    if len(s) <= limit:
        return s
    cut = s[:limit].rsplit(" ", 1)[0].rstrip(",;:-")
    return cut + "\u2026"


def first_location(row):
    locs = row.get("event_locations") or []
    return locs[0] if locs and isinstance(locs[0], dict) else {}


def gps(loc):
    try:
        g = json.loads(loc.get("location_gps") or "[]")
        return float(g[0]["gps_lat"]), float(g[0]["gps_lng"])
    except (ValueError, KeyError, IndexError, TypeError):
        return None


def end_time(loc, day):
    """The City lists end times per location ("08:45 PM"); use the one for this date, if any."""
    try:
        entries = json.loads(loc.get("location_dates") or "[]")
    except ValueError:
        return None
    pick = None
    for e in entries:
        start, last = e.get("startdate") or "", e.get("repeat_enddate") or e.get("enddate") or e.get("startdate") or ""
        if start and start <= day <= (last or start):
            pick = e
            break
    if pick is None and len(entries) == 1:
        pick = entries[0]
    if not pick or not pick.get("endtime"):
        return None
    try:
        return dt.datetime.strptime(pick["endtime"].strip(), "%I:%M %p").strftime("%H:%M")
    except ValueError:
        return None


def distance_m(a, b):
    lat1, lng1 = map(math.radians, a)
    lat2, lng2 = map(math.radians, b)
    x = (lng2 - lng1) * math.cos((lat1 + lat2) / 2)
    return math.hypot(x, lat2 - lat1) * 6371000


def nearest_rink(point, rinks):
    best, best_d = None, RINK_NEAR_M
    for r in rinks:
        if r.get("lat") is None or r.get("lng") is None:
            continue
        d = distance_m(point, (r["lat"], r["lng"]))
        if d <= best_d:
            best, best_d = r["id"], d
    return best


CITY_PLACE_LINK = re.compile(r"toronto\.ca/.*/location/\?id=(\d+)")


def rink_of(row, point, rinks):
    """Lending libraries and the like link to the City's page for the rink, whose id is our rink id."""
    ids = {r["id"] for r in rinks}
    for key in ("event_website", "ticket_website"):
        m = CITY_PLACE_LINK.search(row.get(key) or "")
        if m and m.group(1) in ids:
            return m.group(1)
    return nearest_rink(point, rinks) if point else None


def link_of(row):
    for key in ("event_website", "ticket_website"):
        u = clean(row.get(key))
        if re.match(r"^https://\S+$", u) and len(u) <= 300:
            return u
    return None


def parse(rows, rinks, today):
    """Group the City's rows (one per date) into skating events with their upcoming dates."""
    last_day = (today + dt.timedelta(days=DAYS_AHEAD)).isoformat()
    events = {}
    for row in rows:
        if clean(row.get("event_status")) not in ("", "Approved") or not is_skating(row):
            continue
        when = clean(row.get("calendar_date"))
        m = re.match(r"(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?([+-]\d{2}:\d{2}|Z)?$", when)
        if not m or not (today.isoformat() <= m.group(1) <= last_day):
            continue
        key = clean(row.get("submission_id")) or clean(row.get("event_name")).lower()
        loc = first_location(row)
        ev = events.get(key)
        if ev is None:
            point = gps(loc)
            place = clean(loc.get("location_name"))
            address = clean(loc.get("location_address")).split(", Toronto")[0].split(", ON")[0]
            ev = events[key] = {
                "id": "city-" + re.sub(r"[^a-z0-9-]", "", key.lower())[:40],
                "title": clean(row.get("event_name"))[:80],
                "rink_id": rink_of(row, point, rinks),
                "place": place + (" \u00b7 " + address if address and address.lower() not in place.lower() else ""),
                "details": short_text(row.get("event_description") or row.get("short_description")) or None,
                "link": link_of(row),
                "free": clean(row.get("free_event")) == "Yes",
                "dates": [],
            }
        end = end_time(loc, m.group(1))
        tz = m.group(3) or "-05:00"
        ev["dates"].append([f"{m.group(1)}T{m.group(2)}:00{tz}", f"{m.group(1)}T{end}:00{tz}" if end and end > m.group(2) else None])
    out = []
    for ev in events.values():
        ev["dates"] = sorted({d[0]: d for d in ev["dates"]}.values())
        out.append(ev)
    out.sort(key=lambda e: (e["dates"][0][0], e["title"]))
    return out


def fetch(today):
    """Every row of the City's calendar from today to DAYS_AHEAD days out, 1000 at a time."""
    start = today.isoformat() + "T00:00:00-05:00"
    stop = (today + dt.timedelta(days=DAYS_AHEAD + 1)).isoformat() + "T00:00:00-05:00"
    rows, skip = [], 0
    while True:
        q = urllib.parse.urlencode({
            "$filter": f"calendar_date ge {start} and calendar_date lt {stop}",
            "$select": FIELDS, "$top": "1000", "$skip": str(skip)}, quote_via=urllib.parse.quote)
        req = urllib.request.Request(API + "?" + q, headers={"User-Agent": USER_AGENT, "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=60) as res:
            page = json.loads(res.read().decode("utf-8")).get("value")
        if not isinstance(page, list):
            raise SystemExit("The City's events calendar looked different than expected; keeping the last copy.")
        rows += page
        if len(page) < 1000 or skip > 20000:
            return rows
        skip += 1000


def main():
    today = dt.datetime.now(TORONTO).date()
    rinks = json.loads(RINKS.read_text(encoding="utf-8")).get("rinks", [])
    rows = fetch(today)
    events = parse(rows, rinks, today)
    generated = dt.datetime.now(dt.timezone.utc).replace(microsecond=0).isoformat().replace("+00:00", "Z")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"generated": generated, "page": PAGE, "events": events},
                              ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {OUT.relative_to(ROOT)}: {len(events)} skating events from {len(rows)} calendar rows")


if __name__ == "__main__":
    sys.exit(main())
