# Travel Atlas

A warm editorial travel-journal web app for tracking visited and wishlist places across states and regions — built with **React**, **TypeScript**, **MapLibre GL JS** (OpenFreeMap vector tiles), and **IndexedDB**, designed to deploy directly to **GitHub Pages** with zero API keys.

## Features

- **Focused Regional Atlas**: Starts with **Texas** (**All Texas**, **Houston**, and **Dallas**) with a soft dimmed focus mask, subtle boundary outlines, and locked pan/zoom bounds per region.
- **Custom Editorial Vector Map Styles**: Switch between *Editorial Parchment*, *Atlas Classic*, and *Clean Minimal* live vector basemaps powered by MapLibre GL JS + OpenFreeMap.
- **Add Places Anywhere**: Click directly on the map or search places/addresses via OpenStreetMap Nominatim.
- **Rich Field Journal Details**: Track Visited vs. Want-to-Go status, color-coded categories, 1–5 star ratings, visit dates, custom tags, notes, and compressed local or URL photos.
- **Journal / Photo Gallery View**: Toggle between the interactive Map + List workspace and a full editorial Journal Gallery.
- **Multi-State Extensible**: Add new states and metro regions via `public/regions.json` or directly in the UI with the **Add Region** modal.
- **Local-First & Portable**: Saved in browser IndexedDB with one-click JSON export/import and automatic first-load seeding from `public/places.json`.

## Development

```bash
npm install
npm run dev
```

## Testing & Build

```bash
npm test
npm run build
```

## Adding New States & Regions

You can add regions either directly in the app (**+ Add Region**) or permanently in `public/regions.json`:

```json
{
  "id": "ca-bay-area",
  "state": "California",
  "name": "Bay Area",
  "isStateOverview": false,
  "center": [-122.2711, 37.8044],
  "zoom": 9.5,
  "bounds": [[-122.75, 37.15], [-121.65, 38.25]]
}
```

## Syncing Your Atlas Across Devices via GitHub Pages

1. Open **Backup & Sync** in the app header and click **Export JSON**.
2. Replace `public/places.json` in this repo with your exported `places` array (or full backup file).
3. Commit and push to `main` — GitHub Actions automatically rebuilds and deploys to GitHub Pages.
