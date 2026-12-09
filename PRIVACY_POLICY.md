# 개인정보처리방침 (Privacy Policy)

**최종 수정일: 2026년 12월 9일**

MARS는 계정이나 로그인이 없는 앱입니다. 작성한 데이터는 사용자의 기기에만 저장되며 기기 밖으로 전송되지 않습니다.

## 수집하는 정보

- 개인정보를 수집하지 않습니다.
- 작성한 데이터(일정·할 일, 메모, 노트, 일기)는 사용자 PC의 앱 데이터 폴더에만 저장됩니다.
- Claude Code를 쓰는 경우, 날짜별 토큰 사용량을 보여 주기 위해 같은 PC에 있는 Claude Code 대화 기록 파일을 읽습니다. 읽어서 센 결과도 기기에만 저장됩니다.

**Claude Code로 한 일 제안을 켠 경우 (선택, 기본은 꺼짐)**

- 앱이 이 컴퓨터에 있는 Claude Code 대화 기록(`~/.claude/projects`)에서 사용자가 Claude에게 보낸 글과 그 시각을 읽어 작업 시간 구간을 찾습니다.
- 구간마다 사용자가 보낸 글의 일부(구간당 수백 자 이내)를 이름 요약을 위해 이 컴퓨터에 설치된 사용자의 Claude Code로 보냅니다. Claude Code는 이 글을 사용자의 Claude 계정으로 Anthropic에 전송합니다. 이 요약 호출은 Claude Code 대화 기록에 남지 않도록 실행합니다.
- 제안된 구간, 요약한 이름, 무시한 구간 목록은 기기에만 저장됩니다.
- 사용자가 확정한 블록(이름과 시간)은 다른 할 일과 같이 기기에 저장됩니다.
- 이 기능을 끄면 앱은 대화 기록에서 사용자가 보낸 글을 읽지 않고 Claude Code를 부르지 않으며, 요약해 둔 이름도 지웁니다. (날짜별 토큰 사용량 표시는 기능과 상관없이 대화 기록의 사용량 숫자만 읽습니다.)

광고 또는 분석 SDK는 포함하지 않으며, 앱 사용 기록을 수집하지 않습니다.

## 제3자 제공

수집하는 정보가 없으므로 판매하거나 제3자에게 제공하는 정보도 없습니다. 다만 아래 서비스를 이용합니다.

- Anthropic: Claude Code로 한 일 제안의 이름 요약 (기능을 켠 경우에만, 사용자의 Claude Code를 통해)
- GitHub: 자동 업데이트 확인과 다운로드. 이 과정에서 IP 주소 등 접속 정보가 GitHub에 전달될 수 있습니다.

## 보관과 삭제

- 데이터는 사용자가 삭제할 때까지 기기에 보관됩니다.
- 설정의 '모든 기록 초기화'를 실행하면 기기의 기록이 지워집니다.

## 문의

개인정보처리방침에 대한 문의는 아래 이메일로 연락하시기 바랍니다.

hiri0.dev@gmail.com

---

# Privacy Policy

**Last updated: December 9, 2026**

MARS has no accounts and no sign-in. The data you create is stored on your device only and is never sent anywhere.

## Information We Collect

- We do not collect any personal information.
- The data you create (events and todos, memos, notes, journal entries) is stored only in the app data folder on your PC.
- If you use Claude Code, the app reads the Claude Code transcript files on the same PC to show token usage per day. The resulting counts are also stored on your device only.

**If you turn on "Suggest work done with Claude Code" (optional, off by default)**

- The app reads the messages you sent to Claude, and their times, from the Claude Code conversation history on this computer (`~/.claude/projects`) to find the periods you worked.
- For each period, a short excerpt of the messages you sent (a few hundred characters at most) is passed to your own Claude Code installed on this computer to summarize a name. Claude Code sends it to Anthropic under your Claude account. The app runs this summary call so that it is not saved to your Claude Code conversation history.
- Suggested periods, summarized names, and the list of dismissed periods are stored on your device only.
- Blocks you confirm (their name and time) are saved on your device like any other todo.
- When the feature is off, the app does not read your messages from the conversation history or call Claude Code, and it deletes the names it summarized. (The per-day token usage display reads only the usage numbers in the conversation history, regardless of this setting.)

No advertising or analytics SDKs are included, and we do not collect app usage data.

## Third Parties

Since nothing is collected, nothing is sold or shared. The app does use the following services.

- Anthropic: summarizing names for "Suggest work done with Claude Code" (only if you turn it on, through your own Claude Code)
- GitHub: checking for and downloading updates. GitHub may receive connection information such as your IP address.

## Retention and Deletion

- Data is kept on your device until you delete it.
- "Reset all records" in Settings erases the records on your device.

## Contact

For questions about this privacy policy, please contact:

hiri0.dev@gmail.com
