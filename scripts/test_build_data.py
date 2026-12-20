"""Checks for build_data.py using rows shaped like the City's CSV files.

Run from the repository root:  python3 -m unittest scripts/test_build_data.py
"""

import csv
import datetime as dt
import io
import json
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import build_data as b  # noqa: E402

DROPIN = """Location ID,Course_ID,Course Title,Section,Age Min,Age Max,Start Hour,Start Minute,End Hour,End Min,First Date,Last Date,DayOftheWeek
1001,1,Shinny: Adult (Unsupervised),Skate - Shinny,18,None,19,0,20,30,2026-12-01,2027-03-01,Friday
1001,2,Leisure Skate,Skate - Leisure,0,None,10,0,11,0,2026-12-19,2026-12-19,
1002,3,Ball Hockey,Sports - Ball Hockey,13,17,18,0,19,0,2026-12-01,2027-03-01,Friday
1002,4,Figure Skating,Skate - Figure,6,None,7,15,8,0,2026-12-01,2026-12-31,Saturday
1002,5,Lane Swim,Swim - Lane,6,None,7,0,8,0,2026-12-01,2027-03-01,Friday
1003,6,Shinny: Child with Caregiver,Skate - Shinny,0,12,15,0,16,0,2026-12-01,2027-03-01,Monday
"""
LOCATIONS = """Location ID,Location Name,District,Street No,Street No Suffix,Street Name,Street Type,Street Direction,TTC Information,Accessibility
1001,Greenwood Park,Toronto East York,150,,Greenwood,Ave,,Bus 31,None
1002,Example Arena,North York,25,A,Example,Rd,W,,Fully Accessible
1003,Example Community Centre,Scarborough,9,,Sample,St,,,Partially Accessible
"""
FACILITIES = """Location ID,Facility Type (Display Name)
1001,Outdoor Rink
1001,Skate Trail
1001,Washroom Facility
1001,Fieldhouse
1001,Playground
1002,Indoor Rink
1002,Dressing Room
1002,Change Room Facility
1002,Parking Lot
1002,ProShop
1003,Indoor Rink
1003,Outdoor Rink
"""


def rows(text):
    return list(csv.DictReader(io.StringIO(text)))


class BuildTest(unittest.TestCase):
    def setUp(self):
        self.today = dt.date(2026, 12, 18)  # a Friday
        self.rinks, self.acts, self.rows = b.build(
            rows(DROPIN), rows(LOCATIONS), rows(FACILITIES), {"1001": (43.67, -79.32)}, self.today)
        self.names = [a["name"] for a in self.acts]

    def test_keeps_only_ice_activities(self):
        self.assertNotIn("Ball Hockey", self.names)
        self.assertNotIn("Lane Swim", self.names)
        self.assertIn("Figure Skating", self.names)

    def test_expands_weekly_sessions_within_window(self):
        friday = [r for r in self.rows if self.acts[r[0]]["name"].startswith("Shinny: Adult")]
        self.assertEqual([r[2] for r in friday], ["2026-12-18", "2026-12-25"])  # 14-day window
        self.assertEqual(friday[0][3:], ["19:00", "20:30", 18, None])

    def test_one_off_session_has_no_weekday(self):
        leisure = [r for r in self.rows if self.acts[r[0]]["name"] == "Leisure Skate"]
        self.assertEqual([r[2] for r in leisure], ["2026-12-19"])

    def test_activity_details(self):
        shinny = next(a for a in self.acts if a["name"].startswith("Shinny: Adult"))
        self.assertEqual((shinny["kind"], shinny["unsup"]), ("shinny", True))
        kid = next(a for a in self.acts if "Caregiver" in a["name"])
        self.assertIn("With caregiver", kid["tags"])

    def test_rinks(self):
        by_id = {r["id"]: r for r in self.rinks}
        self.assertEqual(sorted(by_id), ["1001", "1002", "1003"])
        self.assertEqual(by_id["1001"]["type"], "outdoor")
        self.assertEqual(by_id["1002"]["type"], "indoor")
        self.assertEqual(by_id["1003"]["type"], "both")
        self.assertEqual(by_id["1002"]["address"], "25A Example Rd W")
        self.assertEqual(by_id["1001"]["district"], "Toronto and East York")
        self.assertEqual((by_id["1001"]["lat"], by_id["1002"]["lat"]), (43.67, None))

    def test_amenities(self):
        by_id = {r["id"]: r["amen"] for r in self.rinks}
        self.assertEqual(by_id["1001"], ["washroom", "house", "trail"])
        self.assertEqual(by_id["1002"], ["change", "parking", "proshop", "accessible"])
        self.assertEqual(by_id["1003"], ["partacc"])

    def test_rentals_and_snack_bar(self):
        self.assertEqual(b.amenities_of(["Skate Rental Counter", "Snack Bar", "Indoor Rink"]), ["rental", "snack"])
        self.assertEqual(b.amenities_of(["Concession Stand"]), ["snack"])
        self.assertEqual(b.amenities_of(["Indoor Rink"]), [])

    def test_previous_amenities_are_kept_when_location_is_missing(self):
        rinks, _, _ = b.build(rows(DROPIN), [], [], {}, self.today, {"1001": {"amen": ["parking"]}})
        self.assertEqual(next(r for r in rinks if r["id"] == "1001")["amen"], ["parking"])

    def test_rink_type_without_rink_facility(self):
        self.assertEqual(b.rink_type(["Playground"], "College Park"), "outdoor")
        self.assertEqual(b.rink_type([], "Mimico Arena"), "indoor")

    def test_previous_coordinates_are_reused(self):
        rinks, _, _ = b.build(rows(DROPIN), rows(LOCATIONS), rows(FACILITIES), {}, self.today,
                              {"1002": {"lat": 43.7, "lng": -79.4}})
        self.assertEqual(next(r for r in rinks if r["id"] == "1002")["lat"], 43.7)

    def test_coordinates_from_geojson(self):
        geo = [{"LOCATIONID": "7", "geometry": '{"type":"MultiPoint","coordinates":[[-79.4,43.6]]}'},
               {"LOCATIONID": "8", "geometry": '{"type":"Point","coordinates":[-79.5,43.7]}'}]
        self.assertEqual(b.coordinates(geo), {"7": (43.6, -79.4), "8": (43.7, -79.5)})


import build_closures as bc  # noqa: E402

# Shaped like https://www.toronto.ca/data/parks/live/skate.json (December 2026).
FEED = {"districts": None, "assets": [
    {"LocationID": 798, "AssetID": 1001562, "PostedDate": "2026-12-17 14:45:47", "AssetName": "CENTENNIAL PARK - ETOBICOKE - Skate Trail",
     "Reason": "Under Construction", "Comments": None, "Status": 0},
    {"LocationID": 1053, "AssetID": 14267, "PostedDate": "2026-11-28 08:41:04", "AssetName": "Campbell Avenue Playground - Outdoor Artificial Ice Rink",
     "Reason": "Maintenance/Repairs", "Comments": "Maintenance/ Repairs", "Status": 0},
    {"LocationID": 330, "AssetID": 17333, "PostedDate": "2026-02-28 17:16:38", "AssetName": "East York Memorial Arena - Indoor Ice Rink",
     "Reason": "Technical Issues", "Comments": "Please note that the elevator is currently out of service. ", "Status": 2},
]}


class ClosuresTest(unittest.TestCase):
    def test_parse(self):
        out = bc.parse(FEED)
        self.assertEqual([c["id"] for c in out], ["798", "1053", "330"])  # newest first
        trail, campbell, arena = out
        self.assertEqual((trail["part"], trail["closed"], trail["posted"]), ("Skating trail", True, "2026-12-17T14:45"))
        self.assertEqual(campbell["part"], "Outdoor rink")
        self.assertIsNone(campbell["note"])  # same words as the reason
        self.assertEqual((arena["part"], arena["closed"]), ("Indoor rink", False))
        self.assertEqual(arena["note"], "Please note that the elevator is currently out of service.")

    def test_empty_feed(self):
        self.assertEqual(bc.parse({"assets": []}), [])
        self.assertEqual(bc.parse({"assets": None}), [])


import build_city_events as ce  # noqa: E402


def city_row(name, day, time="10:00", sid=None, cats=("Sports",), short="", desc="", link="", gps=None, dates=None, status="Approved"):
    loc = {"location_name": "Some Park", "location_address": "1 Main St, Toronto, ON, M1M 1M1",
           "location_gps": json.dumps([{"gps_lat": gps[0], "gps_lng": gps[1]}]) if gps else "",
           "location_dates": json.dumps(dates or [])}
    return {"submission_id": sid or name, "event_name": name, "calendar_date": f"{day}T{time}:00-05:00",
            "event_category": list(cats), "short_description": short, "event_description": desc,
            "event_locations": [loc], "event_website": link, "ticket_website": None,
            "event_status": status, "free_event": "Yes"}


CITY_RINKS = [{"id": "241", "name": "Trinity Bellwoods Park", "lat": 43.6476, "lng": -79.4196},
              {"id": "1089", "name": "Nathan Phillips Square", "lat": 43.6525, "lng": -79.3835}]


class CityEventsTest(unittest.TestCase):
    today = __import__("datetime").date(2026, 12, 20)

    def test_picks_skating_events_only(self):
        rows = [city_row("Mayor's New Year's Skate Party", "2027-01-01", "13:00"),
                city_row("Cavalcade of Lights", "2026-12-26", desc="Enjoy the tree and public skating at the square."),
                city_row("Natural Ice Exhibition", "2027-01-05", cats=("Arts/Exhibits",), desc="Photos of frozen ice."),
                city_row("Saturday Farmers Market", "2026-12-26", desc="Then enjoy our ice rink."),
                city_row("Hockey Day in the Park", "2027-01-10")]
        titles = [e["title"] for e in ce.parse(rows, CITY_RINKS, self.today)]
        self.assertEqual(titles, ["Cavalcade of Lights", "Mayor's New Year's Skate Party", "Hockey Day in the Park"])

    def test_groups_dates_and_drops_past_and_far_ones(self):
        rows = [city_row("Skate by the Lake", d, sid="s1") for d in ("2026-12-19", "2026-12-22", "2026-12-21", "2027-03-30")]
        rows.append(city_row("Skate by the Lake", "2026-12-21", sid="s1"))  # same date twice
        (ev,) = ce.parse(rows, CITY_RINKS, self.today)
        self.assertEqual([d[0] for d in ev["dates"]], ["2026-12-21T10:00:00-05:00", "2026-12-22T10:00:00-05:00"])

    def test_rink_from_city_link_then_from_location(self):
        rows = [city_row("Skate Lending Library at Trinity-Bellwoods", "2026-12-20", "12:00",
                         link="https://www.toronto.ca/explore-enjoy/parks-recreation/places-spaces/parks-and-recreation-facilities/location/?id=241",
                         dates=[{"startdate": "2026-12-20", "starttime": "12:00 PM", "enddate": "2026-12-20", "endtime": "06:00 PM"}]),
                city_row("Skate Party", "2026-12-21", gps=(43.6527, -79.3838), link="http://example.com/x"),
                city_row("Skate at the Lake", "2026-12-21", gps=(43.6392, -79.3831))]
        lib, party, lake = ce.parse(rows, CITY_RINKS, self.today)
        self.assertEqual((lib["rink_id"], lib["dates"][0][1]), ("241", "2026-12-20T18:00:00-05:00"))
        self.assertEqual(lib["link"][:24], "https://www.toronto.ca/e")
        self.assertEqual((party["rink_id"], party["link"]), ("1089", None))  # only https links
        self.assertIsNone(lake["rink_id"])  # too far from any of our rinks
        self.assertEqual(lake["place"], "Some Park \u00b7 1 Main St")

    def test_unapproved_rows_are_skipped(self):
        self.assertEqual(ce.parse([city_row("Skate Night", "2026-12-21", status="Pending")], CITY_RINKS, self.today), [])


if __name__ == "__main__":
    unittest.main()
