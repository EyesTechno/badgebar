# BadgeBar

See how close you are to your next GitHub achievement.

**Try it:** https://eyestechno.github.io/badgebar/

Type a GitHub username and get a progress bar for each achievement, with what is left for the next tier. You can link straight to a profile: `https://eyestechno.github.io/badgebar/?user=octocat`

Add a second username to compare two people: `https://eyestechno.github.io/badgebar/?user=octocat&vs=torvalds`

GitHub's API does not give the tier of a badge. If you see a higher one on the profile (x2, x3 or x4), choose it under that badge: the bar then starts there and never shows less. "At most 896 to go" means that the exact count is not known, so it is measured from the start of that tier.

You can also sort by the closest achievement, hide the unlocked ones and open a tip for each one. Set a goal, such as gold, to see how far you are from that tier and not only from the next one. Under Pull Shark, a chart shows when the pull requests were merged. It counts the last 300, and says so when there are more.

The page is in English, Spanish, French, Italian and Portuguese, and follows the language of your browser. You can change it at the bottom of the page.

To share it, copy the link or download an image. The link only shows what GitHub's API gives, so the tiers you chose are not in it: anyone could write a link with any tier for anyone. The image has the counts and tiers you filled in, marked as such, and the day it was made.

To show it in the README of your profile, open "Put it in the README of my profile" on the page. It gives you an image in one column, which can also be read on a phone, and the text to paste, like this one:

```html
<a href="https://eyestechno.github.io/badgebar/?user=octocat"><img src="badgebar-octocat-readme.png" width="360" alt="My GitHub achievements"></a>
```

Both go in the repository that has your username as its name. The image does not change by itself: download it again when your numbers change. The link always shows what GitHub's API gives that day.

## What it can and cannot see

| Achievement | Source |
| --- | --- |
| Pull Shark, Starstruck | GitHub's public API |
| Pair Extraordinaire, Galaxy Brain, Quickdraw, YOLO, Public Sponsor, Finishing Touch | You choose the tier that the profile shows, of any person, or type the count. Until you do, the page says it is not filled in |

- It only counts public activity, so the real badge can be higher. GitHub also counts private pull requests, repositories you created in an organization and stars you have lost since. In a check of 65 public profiles in December 2026, the public count gave a lower tier than the real badge for 12 in Pull Shark and 16 in Starstruck, and never a higher one. The page says "at most" for that reason and links to the profile.
- It cannot see the badges. When a count reaches a tier, the page explains why the badge may not be on the profile yet, with a link to [GitHub's thread about the delays](https://github.com/orgs/community/discussions/203416). Choose the tier you see on the profile and the explanation goes away.
- Each day you check your progress, the page saves that day's numbers and draws them as a chart. The history starts on your first visit: nothing before that is made up. After a week and three visits it also estimates when you would reach the next tier, or your goal, at that pace.
- The counts you type, the tiers you choose, that history, your goals, your last username and your language stay in your browser.
- To move all that to another device, save it to a file at the bottom of the page and load it there.
- No login, no token, no tracking.
- GitHub limits how many checks you can make without logging in, so answers are kept for 10 minutes in the same tab.
- GitHub does not publish the tier thresholds. The ones used here are observed by the community.

## MCP server

The same numbers, for any MCP client. It needs [Node.js](https://nodejs.org) 22 or later, and there is nothing to install before:

```json
{
  "mcpServers": {
    "badgebar": {
      "command": "npx",
      "args": ["-y", "github:EyesTechno/badgebar", "mcp"]
    }
  }
}
```

It has one tool, `achievement_progress`: for a username, the tier of each achievement, what is left for the next one and where each number comes from. It also takes the tiers you see on the profile and the counts that only you know. Without them, those achievements are unknown, not zero.

- What the page cannot see, it cannot see either. It says that the real badge can be higher, and that the tiers are observed by the community.
- When a count reaches a tier, it also says why the badge may not be on the profile yet.
- It only asks `api.github.com`, only reads, and saves nothing.
- GitHub limits the requests without a token: a check uses one of 60 per hour and two of 10 searches per minute. At the limit, it says when to try again. To have more, put a token without any permission in the variable `BADGEBAR_TOKEN`: one that can read private repositories would count them too. It reads no other token, and never shows it.

## Run it locally

The page has nothing to install or build. Serve the folder and open it:

```bash
python3 -m http.server
```

Run the tests with Node.js 22 or later:

```bash
npm install
npm test
```

## Contributing

Found a wrong threshold or a missing achievement? Open an issue, or edit the list in `progress.js`.

Want it in your language? Copy the `en` texts in `i18n.js`, translate them and add them to `TEXTS`. The tests tell you if something is missing.

Not affiliated with GitHub. Released under the MIT License.
