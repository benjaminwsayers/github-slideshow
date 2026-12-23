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
