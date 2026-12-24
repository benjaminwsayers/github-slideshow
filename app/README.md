# New Mills Caddie

Speech-first, on-course caddie PWA for New Mills Golf Club (High Peak, Derbyshire). Opens straight into the hole view: GPS front/middle/back, wind plays-like, and a push-to-talk caddie.

## Run

```bash
npm install
npm run dev
npm test
npm run build
```

## Course data

`NewMillsCourseProvider` loads the bundled New Mills dataset: official scorecard plus OpenStreetMap greens, bunkers, fairways, tees, and water. UI code talks only to the `CourseProvider` / `CourseData` interface, so OSM, OpenGolfAPI, or a paid golf GPS API can replace the provider later.

Hole 2 green mapping is flagged `needs_confirmation` in the source data.

## Course mapper

Open `#mapper` or `?mapper=1` to review and drag tee, fairway, and green pins. `scripts/draft-course.mjs` can draft a course from OpenStreetMap or `--audit` an existing JSON file.

## Offline / install

The service worker caches the app shell. Add to the iPhone Home Screen from Safari for a standalone PWA. Wind comes from Open-Meteo and is cached for 15 minutes, with a manual override in Demo mode.

## Caddie

A deterministic engine picks club and target from bag carries, lie, hazards, and today's miss memory. An optional OpenAI or Anthropic key can be stored in localStorage; it is never required.
