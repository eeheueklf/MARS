import { STRINGS, type Lang, type Strings } from '../../shared/i18n'

// 지금 언어의 글 — L.cal.noEvents 처럼 쓴다 (글은 shared/i18n.ts).
// 설정(hooks/useSettings.ts)이 켤 때와 언어를 바꿀 때 갈아 끼운다. 그리는 동안에 읽어야 하므로 모듈 맨 위의 상수에 담아 두지 말 것.
// 언어를 바꾸면 CalendarApp 이 useSettings 로 다시 그려지고 그 아래가 모두 따라 그려진다.
export let L: Strings = STRINGS.ko

export function setLang(lang: Lang): void {
  L = STRINGS[lang]
  document.documentElement.lang = lang
}
