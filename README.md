# MARS

**English** | [한국어](README.ko.md)

A local-first desktop calendar for Windows that keeps your events, todos, time blocks, notes and journal in one window.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en-day-dark.png">
  <img alt="2-day view with yesterday and today side by side, coding work suggestions, the suggestion panel and the journal" src="docs/screenshots/en-day-light.png">
</picture>

The interface is available in Korean and English.

## Features

**Calendar**

- 2-day, week, month and year views.
- Timed, all-day and multi-day events, each with a color.
- Events that repeat daily, on weekdays, weekly on one or more days, every 2 weeks, monthly or yearly, with an optional end date. Change or delete just one, everything from that day on, or all of them.
- Drag on the time grid to create an event; drag to move it or resize it. Hold `Ctrl` while dragging to duplicate it.
- List items inside an event. On single-day all-day events you can fold and unfold them in the 2-day and week views.
- For all-day events, pick the first and last day on a small calendar.
- A mini calendar with dots in each day's event colors, and an agenda for the selected day, in the sidebar.
- Mark an event as a D-day to see how many days are left in the sidebar. Yearly events count down to the next one.
- South Korean public holidays in red with their names, including substitute holidays (shown by default in Korean, can be changed in Settings).
- Hover over a block to see its full title, time and work list.
- Review: the time you scheduled for the day, week, month or year in view by color, compared with the period before (a day is compared with the same weekday last week). Confirmed coding work is also added up by project, and you can copy what you finished as Markdown, grouped by project with pull request links.
- Windows notifications 5, 10 or 30 minutes before an event (10 by default, can be turned off in Settings).
- `Ctrl+K` searches events, todos, memos, notes and the journal at once.
- `Esc` clears the selection, `Delete` removes the selected item.
- Undo a delete, move or time change from the notice, or with `Ctrl+Z`, while the notice is showing (8 seconds).

**Todos and time blocking**

- Today's todos, with sub-todos. Todos planned for later show up on the calendar.
- Repeating todos: daily, on weekdays, weekly on one or more days, every 2 weeks, monthly or yearly, with an optional end date. They show up only on their day, and missed days don't pile up. Days you did them stay on the calendar, even after you delete the todo. "Repeats" in Settings lists every repeating todo and event in one place.
- Todos left unfinished in the last 7 days are summed up in one line, and you can move them to today.
- Drag a todo from the list onto the calendar to give it a time — it becomes a time block.

**Notes and records**

- The sidebar shows today's todos with your latest memos and notes below, and one box at the bottom adds any of them. Click "Memos" or "Notes" to see them all.
- Memos: quick notes you can pin.
- Notes: documents organized in folders. A note opens in a small window over the calendar, and you can expand it.
- Journal: one entry per day, shown next to the 2-day view for the day you pick; days with an entry are marked in the mini calendar.

**Roadmap**

- Set one goal a year for each of money, me and people. Keep something up (so many times a week or a month) or reach a number (from one value to another). A monthly goal can also have a set day, such as the third Saturday. A name is enough to start; you can change how much and until when later.
- Each goal is split into steps over 52 weeks, showing what to do this week and how far you have come. Pick the first and last month of each goal; a goal added mid-year counts from that week. The line above the steps shows this week's targets and dates; point at another week to see that week's.
- The year counts from January 1. Click the start day above the steps to change it, and the 52 weeks count from that day. Numbers and check-in notes you already wrote stay as they are, and goal and check-in events on the calendar are adjusted to the new period from today on.
- "Add to calendar" on a goal's note puts the goal on the calendar as events. Weekly goals and number goals use the weekdays you pick, monthly goals with a set day use that day, and events without a time are all-day. Changing the goal updates events from today on; deleting the goal leaves the events in place.
- Click the number to the right of a goal to write down this week's number.
- In the weekly check-in, write down this week's numbers, what helped and what got in the way. Pick a day and time for the check-in to add it to the calendar as a weekly event. When it gets too much, you can lighten the plan for a few weeks.
- Double-click an empty spot on the board, or use the menu at the top right, to add photos, stickers and handwriting, then drag, turn and resize them. A year holds up to 40 photos. Each goal's 3D icon comes in ten shapes.
- When the roadmap is empty, "Try an example" previews sample goals and a board with photos. Nothing, photos included, is saved until you choose "Start with this".
- Point at the year on the roadmap and choose "Clear" to delete that year's goals and board at once. To-dos and events stay.
- When the year changes, choose which goals to carry on. The boards of past years stay as they were.

**Coding activity** (optional — reads the Claude Code transcripts on the same PC, and GitHub if you turn it on)

- Token usage (on by default, can be turned off in Settings): shows the tokens used per day on the calendar, counted from the transcripts.
- Coding work suggestions (off by default): proposes time blocks for the periods you worked, and shows a "working now" indicator while a session is active. Each block is named locally using the session title, a git commit subject from that time, or the first message you sent. Suggestions appear in the 2-day view, one block for each project. In the week view, confirmed blocks that overlap or touch in time are shown merged into one block. Click a merged block to list the blocks inside it. When a block covers several sessions, it lists a name for each. You can edit the name, then confirm or dismiss each suggestion. Select a confirmed block in the 2-day view to see its list of work again and edit its title on the right.
- When a period of work ends, a Windows notification shows how long it took, and you can confirm it right there (can be turned off in Settings).
- Suggest from GitHub activity (off by default): estimates work that left no transcripts on your PC, such as Claude Code cloud sessions, from the commit times in pull requests you opened. These blocks are marked "Estimated" and link to their pull requests, and work already in the transcripts isn't suggested again. It needs the [GitHub CLI](https://cli.github.com) signed in on the same PC, and MARS connects to GitHub for this only while it is on.
- MARS never runs Claude Code — it only reads the transcript folder, and nothing in the transcripts leaves your PC. See the [privacy policy](PRIVACY_POLICY.md) for exactly what is read and stored.

**App**

- All data is stored as JSON files in the app data folder on your PC.
- Your data is backed up once a day and the last 7 days are kept; restore any of them in Settings. Photos on the roadmap board are not copied every day, but are not deleted while a remaining backup uses them.
- View another PC's records read-only by pointing the app at a folder synced from that PC (e.g. with Syncthing).
- Light and dark themes, and a week that starts on Sunday or Monday.
- Customizable color palette, with your own name for each color.
- Closing the window minimizes it to the system tray; quit from the tray menu.
- Optional launch at system startup.
- Automatic updates from GitHub Releases.

<table>
  <tr>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en-week-dark.png">
        <img alt="Week view" src="docs/screenshots/en-week-light.png">
      </picture>
    </td>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en-month-dark.png">
        <img alt="Month view" src="docs/screenshots/en-month-light.png">
      </picture>
    </td>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/en-year-dark.png">
        <img alt="Year view" src="docs/screenshots/en-year-light.png">
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center">Week — events, time blocks, tokens per day</td>
    <td align="center">Month</td>
    <td align="center">Year — stats and time by color</td>
  </tr>
</table>

## Download

Download the latest Windows installer from the [Releases page](https://github.com/eeheueklf/MARS/releases).

The installer is not code-signed, so Windows SmartScreen may show a warning the first time you run it.

## Build from source

Requirements: Node.js 22 or later and npm. Packaging is configured for Windows only.

```sh
git clone https://github.com/eeheueklf/MARS.git
cd MARS
npm ci
```

| Command | What it does |
| --- | --- |
| `npm run dev` | Run the app in development mode with hot reload |
| `npm run build` | Build the main, preload and renderer bundles into `out/` |
| `npm run preview` | Run the built app |
| `npm run typecheck` | Type-check the main and renderer code |
| `npm test` | Run the tests |
| `npm run package -- --win --publish never` | Build a Windows installer into `dist/` without publishing it (run `npm run build` first) |

`npm run release` and `npm run verify-release` publish and verify official releases and are for maintainers only; see [RELEASING.md](RELEASING.md) for when and how releases are cut.

## Privacy

MARS has no accounts and collects no personal information. See the [privacy policy](PRIVACY_POLICY.md).

## License

MARS is released under the [MIT License](LICENSE).

Third-party license notices are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Trademarks

MARS is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

MARS는 Anthropic과 제휴하지 않았으며, Claude와 Claude Code는 Anthropic의 상표입니다.
