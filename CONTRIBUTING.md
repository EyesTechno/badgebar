# Contributing

Thanks for helping. Small changes are welcome, and the page needs no build.

## Set up

1. Fork the repository and clone your fork.
2. Serve the folder with `python3 -m http.server` and open http://localhost:8000.
3. Run `npm install` once, then `npm test`, with Node.js 22 or later.
4. To test the page in a browser, run `npx playwright install` and `npm run test:page`.

## Style

Run `npm run format` before a commit: Prettier writes the code in one way, and CI checks it.
To skip the commits that only change the format in `git blame`, run `git config blame.ignoreRevsFile .git-blame-ignore-revs` once.

## Where things are

| File | What it holds |
| --- | --- |
| `progress.js` | Achievements, tiers and the progress maths |
| `counts.js` | Checks for the typed counts, and the content of the file that moves them |
| `i18n.js` | Texts and tips in each language |
| `index.html` | The page and its styles |
| `app.js` | What the page does: the search, the buttons and what is known of the user |
| `row.js` | The row of an achievement, with everything that can be typed or opened in it |
| `history.js`, `chart.js` | The daily snapshots and the chart that shows them |
| `timeline.js` | Groups merged pull requests by day, week, month or year |
| `image.js` | The picture to download |
| `readme-card.js` | The narrow picture for the README of a profile, and the text that shows it there |
| `drawing.js` | What both pictures share |
| `account.js` | What is asked to GitHub about someone, for the page and the MCP server |
| `github.js` | The calls of the page to GitHub's API |
| `mcp.js`, `cli.js` | The MCP server and the command that starts it |
| `mcp-github.js` | The calls of the MCP server to GitHub's API |
| `manifest.json`, `server.json` | How MCP clients start the server from a bundle, and its entry in the MCP Registry |
| `storage.js` | What the browser keeps |
| `move.js` | Saves it in a file and loads it in another device |
| `dom.js` | Small helpers to build the page |
| `e2e/` | Browser tests, with GitHub's API faked |

## Changing a tier

GitHub does not publish its thresholds. Say in the pull request how you know the number, for example a public profile that shows it.

## When GitHub fixes the late badges

Look for `late` in `i18n.js`: each language has the explanation in `lateWhy`, and `DELAYS` is the link. The page and the MCP server both use them. Write only what GitHub has said, with its date.

## Adding a language

1. Copy the `en` texts in `i18n.js` and translate them.
2. Add the new language to `TEXTS`.
3. Run `npm test`. It fails if a text or a tip is missing.

The language selector picks it up by itself.

## Release a version

1. Put the version in `package.json`, `package-lock.json`, `manifest.json` and `server.json`, also in its address. `npm test` fails if one is different.
2. Write what is new in `.github/release-notes/v<version>.md`. Without that file, the release lists the pull requests.
3. When it is merged and the tests pass, push the tag `v<version>` on that commit. The `Release` workflow tries the bundle on each system, creates the release and publishes it to the [MCP Registry](https://registry.modelcontextprotocol.io).

A published version cannot be changed or published again. To fix something, release another one.

## Before you open a pull request

- `npm test` passes.
- The page works at 360 px wide, in light and in dark mode.
- One change per pull request.
