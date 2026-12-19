"""Checks for build_data.py using rows shaped like the City's CSV files.

Run from the repository root:  python3 -m unittest scripts/test_build_data.py
"""

import csv
import datetime as dt
import io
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


if __name__ == "__main__":
    unittest.main()
