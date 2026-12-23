# Skate Scout

Every drop-in leisure skate, shinny, pick-up hockey, figure skating and ringette session at the City of Toronto's indoor and outdoor rinks, on one timeline and map. It installs to a phone's home screen and works offline with the last schedules it saw.

## What it does

- **My rinks**: star the rinks you use and see today's sessions at all of them in one timeline, with what's on now and how long until the next one starts. Tap through the next two weeks.
- **Find**: search by rink or activity. Filter by day, activity, indoor or outdoor, time of day and distance. Sort by soonest or closest. Switch to a list of rinks.
- **Map**: every rink on a map, coloured by indoor or outdoor, with its next session.
- **Rink pages**: two weeks of sessions, directions, the City's page for the rink and a share link.

## Where the schedules come from

City of Toronto Open Data: "Registered Programs and Drop In Courses Offering" (drop-in sessions, locations and facilities) and "Parks and Recreation Facilities" (map coordinates). Contains information licensed under the Open Government Licence – Toronto.

`scripts/build_data.py` downloads those files and writes `site/data/rinks.json` and `site/data/sessions.json` (the next 14 days of skating only). The GitHub Action in `.github/workflows/deploy.yml` runs it twice a day and republishes the site. If the City's site is down, the last good copy is published.

## Files

- `site/` is the whole app: `index.html`, `styles.css`, `app.js`, plus the install files (`manifest.webmanifest`, `sw.js`, `icons/`).
- `android/` and `ios/` are the phone apps (Capacitor), which wrap `site/`. See CLAUDE.md.
- `scripts/build_data.py` builds the schedule data. `scripts/test_build_data.py` checks it.

## Try it on your computer

With Python installed, from this folder:

```
python3 -m http.server 8000 --directory site
```

Then open http://localhost:8000.

## Good to know

- GitHub turns off scheduled jobs in a public repository after 60 days with no commits. If schedules stop updating, open the repository's **Actions** tab and turn the workflow back on, or make any small commit.
- Map tiles come from OpenStreetMap, which allows light use with credit. If the app gets popular, switch to a commercial tile provider.
