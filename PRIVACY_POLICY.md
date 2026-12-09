# 개인정보처리방침 (Privacy Policy)

**최종 수정일: 2026년 12월 9일**

MARS는 로그인하지 않아도 쓸 수 있습니다. 로그인하지 않으면 작성한 데이터는 기기 밖으로 나가지 않습니다. Google 계정으로 로그인하면 기기 간 동기화를 위해 아래 정보가 Google Firebase로 전송됩니다.

## 수집하는 정보

**로그인하지 않은 경우**

- 개인정보를 수집하지 않습니다.
- 작성한 데이터는 사용자의 기기에만 저장됩니다.

**Google 계정으로 로그인한 경우 (선택)**

- 계정 정보: Google 계정의 이메일 주소, 이름, 프로필 사진 주소, 계정 식별자(UID). 로그인 처리와 계정 구분에 사용합니다.
- 작성한 데이터: 일정·할 일, 메모, 일기, 위키, 주간 메모. 기기 간 동기화에 사용합니다.

**Claude Code로 한 일 제안을 켠 경우 (선택, 기본은 꺼짐)**

- 앱이 이 컴퓨터에 있는 Claude Code 대화 기록(`~/.claude/projects`)에서 사용자가 Claude에게 보낸 글과 그 시각을 읽어 작업 시간 구간을 찾습니다.
- 구간마다 사용자가 보낸 글의 일부(구간당 수백 자 이내)를 이름 요약을 위해 이 컴퓨터에 설치된 사용자의 Claude Code로 보냅니다. Claude Code는 이 글을 사용자의 Claude 계정으로 Anthropic에 전송합니다. 이 요약 호출은 Claude Code 대화 기록에 남지 않도록 실행합니다.
- 제안된 구간, 요약한 이름, 무시한 구간 목록은 기기에만 저장되며 클라우드로 올라가지 않습니다.
- 사용자가 확정한 블록(이름과 시간)은 다른 할 일과 같이 저장되며, 로그인한 경우 클라우드(Firebase)에 동기화됩니다.
- 이 기능을 끄면 앱은 대화 기록에서 사용자가 보낸 글을 읽지 않고 Claude Code를 부르지 않으며, 요약해 둔 이름도 지웁니다. (날짜별 토큰 사용량 표시는 기능과 상관없이 대화 기록의 사용량 숫자만 읽습니다.)

광고 또는 분석 SDK는 포함하지 않으며, 앱 사용 기록을 수집하지 않습니다.

## 데이터 저장 위치

- 기기: 모든 데이터는 사용자 PC의 앱 데이터 폴더에 저장됩니다.
- 클라우드: 로그인한 경우 위 정보가 Google이 운영하는 Firebase(Authentication, Cloud Firestore)에 저장됩니다. Google의 서버는 국외에 있을 수 있습니다. 데이터는 계정별로 분리되어 저장됩니다.

## 제3자 제공

수집한 정보를 판매하거나 제3자에게 제공하지 않습니다. 다만 아래 서비스를 이용하므로 해당 서비스로 정보가 전송됩니다.

- Google Firebase: 로그인과 동기화 (로그인한 경우에만)
- Anthropic: Claude Code로 한 일 제안의 이름 요약 (기능을 켠 경우에만, 사용자의 Claude Code를 통해)
- GitHub: 자동 업데이트 확인과 다운로드. 이 과정에서 IP 주소 등 접속 정보가 GitHub에 전달될 수 있습니다.

## 보관과 삭제

- 클라우드 데이터는 사용자가 삭제할 때까지 보관됩니다.
- 설정의 데이터 초기화를 실행하면 기기의 데이터와, 로그인한 상태라면 클라우드에 동기화된 데이터가 함께 지워집니다.
- 로그아웃하면 동기화가 멈춥니다. 기기와 클라우드에 이미 저장된 데이터는 그대로 남습니다.
- 계정 정보까지 삭제하려면 아래 이메일로 요청해 주세요.

## 문의

개인정보처리방침에 대한 문의는 아래 이메일로 연락하시기 바랍니다.

hiri0.dev@gmail.com

---

# Privacy Policy

**Last updated: December 9, 2026**

MARS works without signing in. If you do not sign in, the data you create never leaves your device. If you sign in with a Google account, the information below is sent to Google Firebase to sync your data across devices.

## Information We Collect

**If you do not sign in**

- We do not collect any personal information.
- The data you create is stored on your device only.

**If you sign in with a Google account (optional)**

- Account information: the email address, name, profile photo URL, and account identifier (UID) of your Google account. Used to sign you in and to tell accounts apart.
- Content you create: events and todos, notes, journal entries, wiki pages, and weekly notes. Used to sync across your devices.

**If you turn on "Suggest work done with Claude Code" (optional, off by default)**

- The app reads the messages you sent to Claude, and their times, from the Claude Code conversation history on this computer (`~/.claude/projects`) to find the periods you worked.
- For each period, a short excerpt of the messages you sent (a few hundred characters at most) is passed to your own Claude Code installed on this computer to summarize a name. Claude Code sends it to Anthropic under your Claude account. The app runs this summary call so that it is not saved to your Claude Code conversation history.
- Suggested periods, summarized names, and the list of dismissed periods are stored on your device only and are never uploaded.
- Blocks you confirm (their name and time) are saved like any other todo and, if you are signed in, synced to the cloud (Firebase).
- When the feature is off, the app does not read your messages from the conversation history or call Claude Code, and it deletes the names it summarized. (The per-day token usage display reads only the usage numbers in the conversation history, regardless of this setting.)

No advertising or analytics SDKs are included, and we do not collect app usage data.

## Where Data Is Stored

- Device: all data is stored in the app data folder on your PC.
- Cloud: if you sign in, the information above is stored in Firebase (Authentication, Cloud Firestore), operated by Google. Google's servers may be located outside your country. Data is stored separately for each account.

## Third Parties

We do not sell your information or share it with third parties. The app does use the following services, which receive information as described.

- Google Firebase: sign-in and sync (only if you sign in)
- Anthropic: summarizing names for "Suggest work done with Claude Code" (only if you turn it on, through your own Claude Code)
- GitHub: checking for and downloading updates. GitHub may receive connection information such as your IP address.

## Retention and Deletion

- Cloud data is kept until you delete it.
- Resetting data in Settings erases the data on your device and, if you are signed in, the data synced to the cloud.
- Signing out stops syncing. Data already stored on your device and in the cloud remains.
- To have your account information deleted as well, contact us at the email below.

## Contact

For questions about this privacy policy, please contact:

hiri0.dev@gmail.com
