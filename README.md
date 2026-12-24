# New Mills Caddie

Speech-first on-course caddie PWA for New Mills Golf Club, published with GitHub Pages from the `master` branch root.

Live site: https://benjaminwsayers.github.io/github-slideshow/

## Source

The Vite app lives in `app/`. The built static files at the repository root are what GitHub Pages serves.

```bash
cd app
npm ci
npm test
npm run build
```

Copy `app/dist/*` to the repository root after a rebuild. Keep `.nojekyll` so Pages serves the assets without Jekyll.

## Course mapper

Hidden verification UI: `#mapper` or `?mapper=1`, also linked from Setup.

```bash
node app/scripts/draft-course.mjs --audit app/src/data/new-mills.json
node app/scripts/draft-course.mjs --name "New Mills Golf Club" --lat 53.3753 --lng -2.0093 --out new-mills-draft.json
```
