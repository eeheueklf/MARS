# 개인정보처리방침 (Privacy Policy)

**최종 수정일: 2026년 12월 27일**

MARS는 계정이나 로그인이 없는 앱입니다. 작성한 데이터와 앱이 읽은 대화 기록은 사용자의 기기에만 있으며 기기 밖으로 전송되지 않습니다. 앱이 네트워크에 접속하는 것은 업데이트 확인과 다운로드, 그리고 사용자가 'GitHub 활동도 제안'을 켰을 때(기본은 꺼짐) GitHub에서 활동을 읽는 것뿐입니다.

## 수집하는 정보

- 개인정보를 수집하지 않습니다.
- 작성한 데이터(일정·할 일, 메모, 노트, 일기, 로드맵)는 사용자 PC의 앱 데이터 폴더에만 저장됩니다. 하루에 한 번 같은 폴더 안의 `backups`에 복사해 최근 7일 치를 남깁니다. 백업으로 되돌리면 그 직전의 기록도 같은 곳에 복사하며, 이것은 최근 5개까지 남깁니다.
- 로드맵에 적은 목표와 숫자, 시작일, 점검 글, 보드의 스티커와 손글씨는 `roadmap.json`과 `board.json`에 저장합니다. 보드에 붙인 사진은 크기를 줄인 복사본을 만들어 같은 폴더 안의 `photos`에 저장하며, 고른 원본 파일은 바꾸지 않습니다. 사진은 날마다 `backups`에 복사하지 않습니다. 보드에서 지운 사진 파일은 그 사진을 쓰는 백업이 남아 있는 동안 지우지 않고, 쓰는 곳이 없어지면 앱이 하루에 한 번 정리할 때 지웁니다.
- 일정 시작 전 알림을 켜 두면(기본값) 일정 제목과 시각을 Windows 알림으로 띄웁니다. 띄운 알림은 Windows 알림 센터에 남을 수 있습니다.

**Claude Code 대화 기록 읽기**

앱은 이 컴퓨터에 있는 Claude Code 대화 기록(`~/.claude/projects`)을 아래 두 기능을 위해 읽습니다. 읽기만 하며, 읽은 내용은 어디로도 보내지 않습니다. 앱은 Claude Code를 실행하지 않고, Anthropic을 포함한 어떤 서버에도 이 내용을 전송하지 않습니다. 두 기능을 모두 끄면 대화 기록을 전혀 읽지 않습니다.

*토큰 사용량 표시 (기본은 켜짐, 설정에서 끌 수 있음)*

- 대화 기록에서 응답마다 적힌 사용량 숫자와 모델 이름을 세어 날짜별 합계를 달력에 보여 줍니다. 세는 동안 그 줄을 메모리에서 읽지만, 저장하는 것은 날짜별 숫자와 모델 이름뿐입니다.
- 날짜별 합계는 기기의 앱 데이터 폴더(`claude-usage.json`)에만 저장됩니다.
- 끄면 더 세지 않습니다. 이미 저장된 합계는 그대로 남으며, 설정의 '모든 기록 지우기'로 지울 수 있습니다.

*코딩 작업 제안 (선택, 기본은 꺼짐)*

- 대화 기록에서 사용자가 Claude에게 보낸 글과 그 시각, 세션 제목, 작업 폴더 경로를 읽어 작업 시간 구간을 찾고 이름을 붙입니다.
- 이름은 기기 안에서 정합니다. 세션 제목, 그 시간에 작업 폴더에서 만든 git 커밋의 제목(이 컴퓨터의 git으로 읽습니다), 사용자가 처음 보낸 글, 프로젝트(작업 폴더) 이름 가운데 먼저 있는 것을 씁니다. 작업 폴더가 Orca 봇의 폴더(`.orca/bots`)이면 그 폴더의 `bot.json`에서 봇 이름을 읽어 프로젝트 이름으로 쓰고, 처음 보낸 글은 이름으로 쓰지 않습니다.
- 읽은 글, 그리고 확정하기 전의 제안 이름은 앱이 켜져 있는 동안 메모리에만 있고 파일로 저장하지 않습니다.
- 작업이 끝나면 알림을 켜 두면(제안을 켰을 때의 기본값) 제안 이름과 걸린 시간을 Windows 알림으로 띄웁니다. 띄운 알림은 Windows 알림 센터에 남을 수 있습니다. 창을 닫아 트레이에 있는 동안에도 5분마다 대화 기록을 봅니다. 설정에서 끌 수 있습니다.
- 확정하거나 무시한 구간의 목록은 기기에 저장됩니다. 이 목록에는 구간의 시작 시각과 프로젝트 기록 폴더 이름(작업 폴더 경로에서 만들어진 이름)이 들어 있습니다.
- 사용자가 확정한 블록은 다른 할 일과 같이 기기에 저장됩니다. 블록의 이름과 시간, 그 시간에 한 작업 목록(위에서 정한 이름과 프로젝트 이름)이 들어 있습니다.
- 이 기능을 끄면 아래의 'GitHub 활동도 제안'도 함께 멈춥니다.
- 이 기능을 끄면 앱은 대화 기록에서 사용자가 보낸 글과 세션 제목을 읽지 않고 git도 실행하지 않습니다. 확정·무시한 구간 목록과 이미 확정한 블록은 남습니다(다시 켰을 때 같은 제안이 또 뜨지 않게 하기 위해서입니다). 목록은 '모든 기록 지우기'로 지울 수 있습니다.

**GitHub 활동 읽기 (선택, 기본은 꺼짐)**

코딩 작업 제안을 켠 뒤 'GitHub 활동도 제안'을 따로 켰을 때만 GitHub에 접속합니다. 꺼져 있으면 이 기능을 위한 요청을 보내지 않습니다.

- 이 컴퓨터에 설치된 GitHub CLI(`gh`)를 실행해, 거기에 로그인된 계정으로 읽습니다. 읽기만 하며, MARS는 로그인 토큰을 읽거나 저장하거나 로그에 남기지 않습니다.
- 읽는 것: 로그인한 계정 이름, 그 계정이 연 PR 가운데 제안 기간 안에 바뀐 것의 목록, 그 PR들의 커밋 목록입니다. 그 계정이 볼 수 있는 비공개 저장소와 조직 저장소의 PR도 들어갑니다. GitHub의 응답에는 PR 본문과 커밋 메시지, 작성자 이름과 이메일도 들어 있지만, 앱은 저장소 이름, PR 번호·제목·시각, 커밋의 식별자·시각·작성 계정만 씁니다.
- GitHub에 보내는 것: 위 목록을 요청하는 데 필요한 계정 이름, 기간, 저장소 이름과 PR 번호입니다. 일정·메모·일기나 Claude Code 대화 기록의 내용은 보내지 않습니다.
- 같은 작업을 두 번 제안하지 않으려고, 작업 폴더의 git 설정에 적힌 원격 저장소 주소를 이 컴퓨터의 git으로 읽습니다. 이 주소는 어디로도 보내지 않습니다.
- 읽은 내용은 앱이 켜져 있는 동안 메모리에만 있고, 끄면 바로 버립니다. 확정하거나 무시하면 그 구간에 든 커밋의 저장소 이름과 시각이 위의 확정·무시 목록에 저장되고, 확정한 블록에는 PR 제목, 저장소 이름, PR 주소가 남습니다. PR 링크를 누르면 기본 브라우저가 GitHub의 그 페이지를 엽니다.
- 앱을 켤 때, 제안을 새로 받을 때, 설정 화면을 열 때, 그리고 창이 보이는 동안 약 15분마다 읽습니다.

광고 또는 분석 SDK는 포함하지 않으며, 앱 사용 기록을 수집하지 않습니다.

## 제3자 제공

수집하는 정보가 없으므로 판매하거나 제3자에게 제공하는 정보도 없습니다. 다만 아래 서비스를 이용합니다.

- GitHub: 자동 업데이트 확인과 다운로드, 그리고 'GitHub 활동도 제안'을 켰을 때 활동 읽기. 이 과정에서 IP 주소 등 접속 정보가 GitHub에 전달될 수 있습니다.

## 보관과 삭제

- 데이터는 사용자가 삭제할 때까지 기기에 보관됩니다.
- 반복하는 할 일을 지우면 앞으로의 반복만 멈추고, 할 일의 이름과 한 날의 기록은 남습니다. 달력에서 한 날의 체크를 모두 풀면 이것도 지워집니다.
- 설정의 '모든 기록 지우기'를 실행하면 일정·할 일, 메모, 노트, 일기, 로드맵과 사진, 저장된 날짜별 토큰 사용량, 코딩 작업 제안의 확정·무시 목록, 백업이 지워집니다. 설정과 창 위치는 남습니다.
- 기록 파일이 깨져 읽을 수 없으면 앱은 그 파일을 지우지 않고 같은 폴더에 이름을 바꿔(`todos.corrupt-날짜-시각.json` 등) 남깁니다. 이 파일은 '모든 기록 지우기'로 지워지지 않으므로 기록 폴더에서 직접 지워야 합니다.
- 토큰 사용량 표시를 켜 둔 채로 지우면, 앱은 컴퓨터에 남아 있는 Claude Code 대화 기록에서 사용량을 다시 셉니다.

## 문의

개인정보처리방침에 대한 문의는 아래 이메일로 연락하시기 바랍니다.

hiri0.dev@gmail.com

MARS는 Anthropic과 제휴하지 않았으며, Claude와 Claude Code는 Anthropic의 상표입니다.

---

# Privacy Policy

**Last updated: December 27, 2026**

MARS has no accounts and no sign-in. The data you create and the transcripts the app reads stay on your device and are never sent anywhere. The only network access the app makes is checking for and downloading updates and, when you turn on "Suggest from GitHub activity" (off by default), reading your activity from GitHub.

## Information We Collect

- We do not collect any personal information.
- The data you create (events and todos, memos, notes, journal entries, the roadmap) is stored only in the app data folder on your PC. Once a day it is copied to `backups` in the same folder, and the last 7 days are kept. When you restore a backup, your data from just before the restore is copied there too, and the last 5 of these copies are kept.
- The goals, numbers, start day and check-in notes in the roadmap and the stickers and handwriting on its board are stored in `roadmap.json` and `board.json`. Photos you put on the board are saved as smaller copies in `photos` in the same folder, and the files you picked are not changed. Photos are not copied to `backups` every day. The file of a photo you removed from the board is kept while a remaining backup uses it, and the app deletes it in its once-a-day cleanup when nothing uses it.
- When event reminders are on (the default), the app shows the event title and time as a Windows notification, which may stay in the Windows notification center.

**Reading Claude Code transcripts**

The app reads the Claude Code transcripts on this computer (`~/.claude/projects`) for the two features below. It only reads them, and nothing it reads is sent anywhere. The app does not run Claude Code and does not send this content to any server, including Anthropic. With both features off, the app does not read the transcripts at all.

*Token usage display (on by default, can be turned off in Settings)*

- The app counts the usage numbers and model name recorded with each response and shows per-day totals on the calendar. Those lines are read in memory while counting, but only the per-day numbers and model names are stored.
- The per-day totals are stored only in the app data folder on your device (`claude-usage.json`).
- When turned off, nothing more is counted. Totals already stored stay, and "Delete all data" in Settings removes them.

*Coding work suggestions (optional, off by default)*

- The app reads the messages you sent to Claude and their times, the session titles and the working folder paths from the transcripts to find the periods you worked and to name them.
- Names are chosen on your device. The app uses the first of these that exists: the session title, the subject of a git commit made in the working folder during that time (read with the git on this computer), the first message you sent, or the project (working folder) name. If the working folder belongs to an Orca bot (`.orca/bots`), the app reads the bot's name from `bot.json` in that folder and uses it as the project name, and does not use the first message as a name.
- The messages it reads, and the suggested names until you confirm a suggestion, are held in memory only while the app is running and are not written to a file.
- When "Notify when work ends" is on (the default once suggestions are on), the app shows the suggested name and duration as a Windows notification, which may stay in the Windows notification center. It also checks the transcripts every 5 minutes while the window is closed to the tray. You can turn this off in Settings.
- The list of periods you confirmed or dismissed is stored on your device. It contains each period's start time and the project's transcript folder name (a name derived from the working folder path).
- Blocks you confirm are saved on your device like any other todo: their name and time, and the list of work in that period (the names chosen as above and their project names).
- Turning this feature off also stops "Suggest from GitHub activity" below.
- When the feature is off, the app does not read your messages or session titles from the transcripts and does not run git. The confirmed/dismissed list and the blocks you already confirmed stay (so the same suggestions do not come back when you turn it on again). "Delete all data" removes the list.

**Reading GitHub activity (optional, off by default)**

The app connects to GitHub for this only when coding work suggestions are on and you separately turn on "Suggest from GitHub activity". While it is off, the app makes no requests for this feature.

- The app runs the GitHub CLI (`gh`) installed on this computer and reads as the account signed in there. It only reads. MARS never reads, stores or logs the sign-in token.
- What it reads: the signed-in account name, the list of pull requests that account opened and that changed within the suggestion period, and the commits in those pull requests. This includes private and organization repositories the account can see. GitHub's responses also contain pull request descriptions, commit messages and author names and emails, but the app uses only the repository name, the pull request number, title and time, and each commit's identifier, time and author account.
- What it sends to GitHub: the account name, period, repository names and pull request numbers needed to request those lists. Your events, memos, journal and Claude Code transcripts are not sent.
- To avoid suggesting the same work twice, the app reads the remote repository addresses from the git configuration of your working folders, using the git on this computer. These addresses are not sent anywhere.
- What it reads is held in memory only while the app is running and is discarded as soon as you turn the feature off. When you confirm or dismiss a suggestion, the repository name and time of each commit in it are stored in the confirmed/dismissed list above, and a confirmed block keeps the pull request titles, repository name and pull request links. Clicking a link opens that GitHub page in your default browser.
- It reads when the app starts, when suggestions are refreshed, when Settings is opened, and about every 15 minutes while the window is visible.

No advertising or analytics SDKs are included, and we do not collect app usage data.

## Third Parties

Since nothing is collected, nothing is sold or shared. The app does use the following services.

- GitHub: checking for and downloading updates, and reading activity when "Suggest from GitHub activity" is on. GitHub may receive connection information such as your IP address.

## Retention and Deletion

- Data is kept on your device until you delete it.
- Deleting a repeating todo only stops it from repeating. Its name and the days you did it stay. Unchecking all of those days on the calendar removes them too.
- "Delete all data" in Settings erases events and todos, memos, notes, journal entries, the roadmap and its photos, the stored per-day token usage, the confirmed/dismissed list of coding work suggestions, and the backups. Settings and the window position stay.
- If a data file is corrupted and can't be read, the app does not delete it but renames it in the same folder (for example `todos.corrupt-<date>-<time>.json`). "Delete all data" does not remove these files; delete them yourself from the data folder.
- If the token usage display is on when you delete, the app counts usage again from the Claude Code transcripts that remain on the computer.

## Contact

For questions about this privacy policy, please contact:

hiri0.dev@gmail.com

MARS is not affiliated with Anthropic. Claude and Claude Code are trademarks of Anthropic.
