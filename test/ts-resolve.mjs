// 시험할 때 .ts 파일이 서로를 확장자 없이 불러와도 찾게 한다 — `npm test` 가 --import 로 먼저 읽는다.
// (앱은 번들러가 찾아 주지만, node 는 './layout' 을 './layout.ts' 로 찾아 주지 않는다)
import { registerHooks } from 'node:module'

registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context)
    } catch (err) {
      if (err?.code !== 'ERR_MODULE_NOT_FOUND' || !/^\.\.?\//.test(specifier)) throw err
      return nextResolve(specifier + '.ts', context)
    }
  },
})
