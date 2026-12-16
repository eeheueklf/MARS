# MARS

[English](README.md) | **한국어**

일정, 할 일, 시간 블록, 노트, 일기를 한 창에 두는 Windows용 로컬 데스크톱 캘린더입니다. 계정도, 동기화 서버도 없습니다.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshots/ko-day-dark.png">
  <img alt="겹친 코딩 작업 제안, 제안 패널, 일기가 보이는 일 보기" src="docs/screenshots/ko-day-light.png">
</picture>

앱 화면은 한국어와 영어를 지원합니다.

## 기능

**캘린더**

- 일, 주, 월 보기와 1~7일 사이의 원하는 기간 보기.
- 시간 일정, 종일 일정, 여러 날 일정. 일정마다 색을 고를 수 있습니다.
- 시간표를 끌어서 일정을 만들고, 끌어서 옮기거나 길이를 바꿉니다.
- 사이드바에 미니 캘린더와 고른 날의 일정 목록.
- `Esc`는 선택을 풀고, `Delete`는 고른 항목을 지웁니다.

**할 일과 타임 블로킹**

- 오늘과 다음 할 일, 하위 할 일, 매일 반복하는 할 일.
- 목록의 할 일을 캘린더로 끌어 놓으면 시간이 잡혀 시간 블록이 됩니다.

**노트와 기록**

- 메모: 고정할 수 있는 짧은 메모.
- 노트: 폴더로 정리하는 문서.
- 일기: 하루에 한 편, 일 보기 옆에 보입니다. 일기를 쓴 날은 미니 캘린더에 표시됩니다.

**코딩 활동** (선택 — 같은 PC의 Claude Code 대화 기록을 읽습니다)

- 토큰 사용량 (기본으로 켜짐, 설정에서 끌 수 있음): 대화 기록에서 센 날짜별 토큰 사용량을 캘린더에 보여 줍니다.
- 코딩 작업 제안 (기본으로 꺼짐): 작업한 시간대를 시간 블록으로 제안하고, 세션이 이어지는 동안 "작업 중" 표시를 보여 줍니다. 블록 이름은 PC 안에서 세션 제목, 그 시간의 git 커밋 제목, 처음 보낸 글 중에서 정합니다. 한 블록에 여러 세션이 들어 있으면 세션마다 이름을 하나씩 보여 줍니다. 이름을 고친 뒤 제안마다 확정하거나 무시할 수 있습니다.
- MARS는 대화 기록을 읽기만 합니다. Claude Code를 실행하지 않고, 읽은 내용은 PC 밖으로 나가지 않습니다. 무엇을 읽고 저장하는지는 [개인정보 처리방침](PRIVACY_POLICY.md)에 있습니다.

**앱**

- 모든 데이터는 PC의 앱 데이터 폴더에 JSON 파일로 저장됩니다.
- 폴더 동기화 도구로 받아 온 폴더를 지정하면 다른 PC의 기록을 읽기 전용으로 볼 수 있습니다.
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

## 주요 PR

- [#3 Claude Code 실행을 없애고 제안 이름을 로컬에서 정한다](https://github.com/eeheueklf/MARS/pull/3)
- [#21 자정을 넘기는 일정: 겹침 배치 범위, 목록에서 놓기, 주 보기의 얇은 조각](https://github.com/eeheueklf/MARS/pull/21)
- [#5 Claude Code 기록을 못 읽으면 설정에 알린다](https://github.com/eeheueklf/MARS/pull/5)

## 개인정보

MARS에는 계정이 없고 개인정보를 수집하지 않습니다. [개인정보 처리방침](PRIVACY_POLICY.md)을 보세요.

## 라이선스

MARS는 [MIT 라이선스](LICENSE)로 배포됩니다.

서드파티 라이선스 고지는 [THIRD_PARTY_LICENSES.txt](THIRD_PARTY_LICENSES.txt)에 있습니다.

## 상표

MARS는 Anthropic과 제휴하지 않았으며, Claude와 Claude Code는 Anthropic의 상표입니다.
