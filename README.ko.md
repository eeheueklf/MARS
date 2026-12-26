# MARS

[English](README.md) | **한국어**

일정, 할 일, 시간 블록, 노트, 일기를 한 창에 두는 Windows용 로컬 데스크톱 캘린더입니다. 

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ko-day-dark.png">
  <img alt="어제와 오늘이 나란히 보이는 2일 보기. 코딩 작업 제안, 제안 패널, 일기가 함께 보인다" src="docs/screenshots/ko-day-light.png">
</picture>

앱 화면은 한국어와 영어를 지원합니다.

## 기능

**캘린더**

- 2일, 주, 월, 연 보기.
- 시간 일정, 종일 일정, 여러 날 일정. 일정마다 색을 고를 수 있습니다.
- 매일·평일마다·매주·2주마다·매월·매년 반복하는 일정. 끝나는 날을 정할 수 있고, 이 날만, 이 날부터, 또는 모두 고치거나 지울 수 있습니다.
- 시간표를 끌어서 일정을 만들고, 끌어서 옮기거나 길이를 바꿉니다. `Ctrl`을 누른 채 끌면 복제됩니다.
- 일정 안에 하위 항목을 적습니다. 하루짜리 종일 일정은 2일·주 보기에서 펼치고 접을 수 있습니다.
- 종일 일정은 작은 달력에서 첫 날과 마지막 날을 고를 수 있습니다.
- 사이드바에 그날 일정의 색을 점으로 찍은 미니 캘린더와 고른 날의 일정 목록.
- 일정에 D-day를 켜면 며칠 남았는지 사이드바에 보입니다. 매년 반복하는 일정은 다음 날짜까지 셉니다.
- 우리나라 공휴일을 대체공휴일까지 빨간 날짜와 이름으로 표시 (한국어로 쓸 때 기본으로 켜져 있고 설정에서 바꿈).
- 블록에 마우스를 올리면 전체 제목, 시간, 작업 목록이 보입니다.
- 돌아보기: 지금 보는 하루, 한 주, 한 달, 한 해에 잡은 시간을 색별로 더하고 앞 기간과 비교합니다 (하루는 지난주 같은 요일과). 확정한 코딩 작업은 프로젝트별 시간도 보여 주고, 끝낸 일을 프로젝트별로 묶어 PR 링크와 함께 마크다운으로 복사할 수 있습니다.
- 일정 시작 5·10·30분 전에 Windows 알림 (기본은 10분, 설정에서 끌 수 있음).
- `Ctrl+K`로 일정, 할 일, 메모, 노트, 일기를 한 번에 찾습니다.
- `Esc`는 선택을 풀고, `Delete`는 고른 항목을 지웁니다.
- 지우기, 옮기기, 시간 바꾸기 등은 알림이 떠 있는 동안(8초) 알림이나 `Ctrl+Z`로 되돌립니다.

**할 일과 타임 블로킹**

- 오늘과 다음 할 일, 하위 할 일, 매일 반복하는 할 일.
- 지난 7일 안에 못 끝낸 할 일을 한 줄로 알리고, 눌러서 오늘로 옮깁니다.
- 목록의 할 일을 캘린더로 끌어 놓으면 시간이 잡혀 시간 블록이 됩니다.

**노트와 기록**

- 메모: 고정할 수 있는 짧은 메모.
- 노트: 폴더로 정리하는 문서.
- 일기: 하루에 한 편, 2일 보기 옆에 고른 날의 것이 보입니다. 일기를 쓴 날은 미니 캘린더에 표시됩니다.
- 로드맵: 정해진 칸이 없는 판에 목표를 놓고, 지금 숫자와 목표 숫자로 얼마나 왔는지 봅니다. 숫자를 고칠 때마다 그날의 기록이 남아 그래프로 보이고, 네 주 넘게 쌓이면 지금 속도로 목표에 닿을 날을 어림합니다. 달력에서 일정을 고르고 아래 막대의 깃발을 누르면 목표에 이을 수 있고, 확정한 코딩 작업은 프로젝트째로 잇습니다. 목표마다 지나온 단계와 이번 주에 쓴 시간이 보이고, 목표를 누르면 이번 주에 이어진 일정과 그래프를 따로 놓을 수 있습니다. 어느 목표에도 닿지 않은 일정도 놓을 수 있습니다. 사진은 끌어다 놓고, 빈 곳을 두 번 누르면 글을 씁니다. 놓은 것은 모두 옮기고 키우고 돌릴 수 있습니다.

**코딩 활동** (선택 — 같은 PC의 Claude Code 대화 기록을 읽고, 켜면 GitHub도 읽습니다)

- 토큰 사용량 (기본으로 켜짐, 설정에서 끌 수 있음): 대화 기록에서 센 날짜별 토큰 사용량을 캘린더에 보여 줍니다.
- 코딩 작업 제안 (기본으로 꺼짐): 작업한 시간대를 시간 블록으로 제안하고, 세션이 이어지는 동안 "작업 중" 표시를 보여 줍니다. 블록 이름은 PC 안에서 세션 제목, 그 시간의 git 커밋 제목, 처음 보낸 글 중에서 정합니다. 제안은 2일 보기에 프로젝트마다 따로 보입니다. 확정한 블록은 주 보기에서 시간이 겹치거나 맞닿으면 한 블록으로 합쳐 보여 줍니다. 합친 블록을 누르면 안에 든 블록이 펼쳐집니다. 한 블록에 여러 세션이 들어 있으면 이름을 하나씩 보여 줍니다. 이름을 고친 뒤 제안마다 확정하거나 무시할 수 있습니다. 확정한 블록을 2일 보기에서 고르면 오른쪽에서 작업 목록을 다시 보고 제목을 고칠 수 있습니다.
- 작업이 끝나면 걸린 시간을 Windows 알림으로 알려 주고, 거기서 바로 확정할 수 있습니다 (설정에서 끌 수 있음).
- GitHub 활동도 제안 (기본으로 꺼짐): Claude Code 클라우드 세션처럼 PC에 대화 기록이 남지 않는 작업을, 내가 연 PR의 커밋 시각으로 어림해 제안합니다. 이런 블록에는 "어림한 시간"이라고 표시하고 PR 링크를 넣으며, 대화 기록에 이미 있는 작업은 다시 제안하지 않습니다. 같은 PC에 [GitHub CLI](https://cli.github.com)가 로그인돼 있어야 하고, 켰을 때만 이 기능을 위해 GitHub에 접속합니다.
- MARS는 Claude Code를 실행하지 않고 대화 기록 폴더를 읽기만 하며, 대화 기록의 내용은 PC 밖으로 나가지 않습니다. 무엇을 읽고 저장하는지는 [개인정보 처리방침](PRIVACY_POLICY.md)에 있습니다.

**앱**

- 모든 데이터는 PC의 앱 데이터 폴더에 JSON 파일로 저장됩니다.
- 하루에 한 번 기록을 백업해 최근 14일 치를 남기고, 설정에서 고른 날로 되돌립니다.
- 다른 PC에서 동기화해 온 폴더(예: Syncthing)를 지정하면 다른 PC의 기록을 읽기 전용으로 볼 수 있습니다.
- 밝은 테마와 어두운 테마, 한 주를 일요일과 월요일 중 언제 시작할지 고를 수 있습니다.
- 색 팔레트를 바꾸고 색마다 이름을 붙일 수 있습니다.
- 창을 닫으면 시스템 트레이로 숨고, 트레이 메뉴에서 종료합니다.
- 시스템을 켤 때 같이 실행 (선택).
- GitHub Releases에서 자동 업데이트.

<table>
  <tr>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ko-week-dark.png">
        <img alt="주 보기" src="docs/screenshots/ko-week-light.png">
      </picture>
    </td>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ko-month-dark.png">
        <img alt="월 보기" src="docs/screenshots/ko-month-light.png">
      </picture>
    </td>
    <td width="33%">
      <picture>
        <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ko-year-dark.png">
        <img alt="연 보기" src="docs/screenshots/ko-year-light.png">
      </picture>
    </td>
  </tr>
  <tr>
    <td align="center">주 — 일정, 시간 블록, 날짜별 토큰</td>
    <td align="center">월</td>
    <td align="center">연 — 통계와 색별 시간</td>
  </tr>
</table>

## 다운로드

[Releases 페이지](https://github.com/eeheueklf/MARS/releases)에서 최신 Windows 설치 파일을 받습니다.

설치 파일은 코드 서명이 되어 있지 않아서, 처음 실행할 때 Windows SmartScreen 경고가 뜰 수 있습니다.

## 소스에서 빌드

필요한 것: Node.js 22 이상과 npm. 패키징은 Windows만 설정되어 있습니다.

```sh
git clone https://github.com/eeheueklf/MARS.git
cd MARS
npm ci
```

| 명령 | 하는 일 |
| --- | --- |
| `npm run dev` | 개발 모드로 실행 (핫 리로드) |
| `npm run build` | main, preload, renderer 번들을 `out/`에 빌드 |
| `npm run preview` | 빌드한 앱 실행 |
| `npm run typecheck` | main과 renderer 코드 타입 검사 |
| `npm test` | 테스트 실행 |
| `npm run package -- --win --publish never` | 배포하지 않고 Windows 설치 파일을 `dist/`에 빌드 (먼저 `npm run build`) |

`npm run release`와 `npm run verify-release`는 공식 릴리스를 배포하고 검증하는 관리자용 명령입니다. 언제, 어떻게 릴리스하는지는 [RELEASING.md](RELEASING.md)에 있습니다.

## 개인정보

MARS에는 계정이 없고 개인정보를 수집하지 않습니다. [개인정보 처리방침](PRIVACY_POLICY.md)을 보세요.

## 라이선스

MARS는 [MIT 라이선스](LICENSE)로 배포됩니다.

서드파티 라이선스 고지는 [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt)에 있습니다.

## 상표

MARS는 Anthropic과 제휴하지 않았으며, Claude와 Claude Code는 Anthropic의 상표입니다.
