# MARS

A local-first desktop calendar for Windows that keeps your events, todos, time blocks, notes and journal in one window — no account, no sync server.

<!-- TODO: add a screenshot or GIF of the week view (e.g. docs/screenshot.png) -->
> _Screenshot coming soon._

The app's interface is in Korean.

## Features

**Calendar**

- Day, week and month views, plus any custom span of 1–7 days.
- Timed, all-day and multi-day events, each with a color.
- Drag on the time grid to create an event; drag to move it or resize it.
- A mini calendar and an agenda for the selected day in the sidebar.
- Keyboard shortcuts: `C` new event, `T` today, `D` / `W` / `M` day / week / month, `1`–`7` number of days, `←` / `→` (or `K` / `J`) previous / next, `Delete` remove the selected item.

**Todos and time blocking**

- Todos for today and upcoming, with sub-todos and daily repeating todos.
- Drag a todo from the list onto the calendar to give it a time — it becomes a time block.

**Notes and records**

- Memos: quick notes you can pin.
- Notes: documents organized in folders.
- Journal: one entry per day, shown next to the day view; days with an entry are marked in the mini calendar.

**Coding activity** (optional — reads the Claude Code transcripts on the same PC)

- Token usage (on by default, can be turned off in Settings): shows the tokens used per day on the calendar, counted from the transcripts.
- Coding work suggestions (off by default): proposes time blocks for the periods you worked, and shows a "working now" indicator while a session is active. Each block is named on your PC from the session title, a git commit subject from that time, or the first message you sent. When a block covers several sessions or projects, it lists a name for each. You can edit the name, then confirm or dismiss each suggestion.
- MARS only reads the transcripts. It does not run Claude Code, and nothing it reads leaves your PC. See the [privacy policy](PRIVACY_POLICY.md) for exactly what is read and stored.

**App**

- All data is stored as JSON files in the app data folder on your PC.
- View another PC's records read-only by pointing the app at a folder that a folder-sync tool brought over.
- Customizable color palette, with your own name for each color.
- Closing the window hides it to the system tray; quit from the tray menu.
- Optional launch at system startup.
- Automatic updates from GitHub Releases.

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

## Featured pull requests

- [#3 Claude Code 실행을 없애고 제안 이름을 로컬에서 정한다](https://github.com/eeheueklf/MARS/pull/3)
- [#21 자정을 넘기는 일정: 겹침 배치 범위, 목록에서 놓기, 주 보기의 얇은 조각](https://github.com/eeheueklf/MARS/pull/21)
- [#5 Claude Code 기록을 못 읽으면 설정에 알린다](https://github.com/eeheueklf/MARS/pull/5)

## Privacy

MARS has no accounts and collects no personal information. See the [privacy policy](PRIVACY_POLICY.md).

## License

MARS is released under the [MIT License](LICENSE).

Third-party license notices are in [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt).

## Trademarks

MARS is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.

MARS는 Anthropic과 제휴하지 않았으며, Claude와 Claude Code는 Anthropic의 상표입니다.
