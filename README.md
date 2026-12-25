# BadgeBar

See how close you are to your next GitHub achievement.

**Try it:** https://eyestechno.github.io/badgebar/

Type a GitHub username and get a progress bar for each achievement, with what is left for the next tier. You can link straight to a profile: `https://eyestechno.github.io/badgebar/?user=octocat`

The page is in English, Spanish, French, Italian and Portuguese, and follows the language of your browser.

## What it can and cannot see

| Achievement | Source |
| --- | --- |
| Pull Shark, Starstruck | GitHub's public API |
| Pair Extraordinaire, Galaxy Brain, Quickdraw, YOLO, Public Sponsor, Finishing Touch | You type your count |

- It only counts public activity.
- The counts you type stay in your browser.
- No login, no token, no tracking.
- GitHub limits how many checks you can make per hour without logging in.
- GitHub does not publish the tier thresholds. The ones used here are observed by the community.

## Run it locally

There is nothing to install or build. Serve the folder and open it:

```bash
python3 -m http.server
```

Run the tests with Node.js 22 or later:

```bash
npm test
```

## Contributing

Found a wrong threshold or a missing achievement? Open an issue, or edit the list in `progress.js`.

Want it in your language? Copy the `en` texts in `i18n.js`, translate them and add them to `TEXTS`. The tests tell you if something is missing.

Not affiliated with GitHub. Released under the MIT License.
