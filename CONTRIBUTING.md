# Contributing

Thanks for helping. Small changes are welcome, and the page needs no build.

## Set up

1. Fork the repository and clone your fork.
2. Serve the folder with `python3 -m http.server` and open http://localhost:8000.
3. Run `npm install` once, then `npm test`, with Node.js 22 or later.
4. To test the page in a browser, run `npx playwright install` and `npm run test:page`.

## Where things are

| File | What it holds |
| --- | --- |
| `progress.js` | Achievements, tiers and the progress maths |
| `counts.js` | Checks for the typed counts and the file that moves them |
| `i18n.js` | Texts and tips in each language |
| `index.html` | The page and its styles |
| `app.js` | What the page does |
| `history.js`, `chart.js` | The daily snapshots and the chart that shows them |
| `timeline.js` | Groups merged pull requests by day, week, month or year |
| `image.js` | The picture to download |
| `account.js` | What is asked to GitHub about someone, for the page and the MCP server |
| `github.js` | The calls of the page to GitHub's API |
| `mcp.js`, `cli.js` | The MCP server and the command that starts it |
| `storage.js` | What the browser keeps |
| `dom.js` | Small helpers to build the page |
| `e2e/` | Browser tests, with GitHub's API faked |

## Changing a tier

GitHub does not publish its thresholds. Say in the pull request how you know the number, for example a public profile that shows it.

## Adding a language

1. Copy the `en` texts in `i18n.js` and translate them.
2. Add the new language to `TEXTS`.
3. Run `npm test`. It fails if a text or a tip is missing.

The language selector picks it up by itself.

## Before you open a pull request

- `npm test` passes.
- The page works at 360 px wide, in light and in dark mode.
- One change per pull request.
