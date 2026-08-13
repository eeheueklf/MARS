import { useState, useEffect } from 'react'

interface Props {
  isActive: boolean
}

function toEmbedUrl(url: string): string | null {
  try {
    const u = new URL(url.trim())
    const base = 'https://www.youtube.com/embed/'
    const common = 'autoplay=1&rel=0&loop=1&modestbranding=1'

    if (u.hostname === 'youtu.be') {
      const id = u.pathname.slice(1)
      if (!id) return null
      // 단일 영상 반복은 loop=1 + playlist=ID 필요
      return `${base}${id}?${common}&playlist=${id}`
    }
    if (u.hostname.includes('youtube.com')) {
      if (u.pathname === '/watch') {
        const v = u.searchParams.get('v')
        const list = u.searchParams.get('list')
        if (list) return `${base}videoseries?list=${list}&${common}`
        if (v) return `${base}${v}?${common}&playlist=${v}`
      }
      if (u.pathname === '/playlist') {
        const list = u.searchParams.get('list')
        if (list) return `${base}videoseries?list=${list}&${common}`
      }
      if (u.pathname.startsWith('/embed/')) return url
    }
    return null
  } catch {
    return null
  }
}

export function MusicView({ isActive }: Props) {
  const [inputUrl, setInputUrl] = useState('')
  const [currentUrl, setCurrentUrl] = useState<string | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    window.api.loadMusic().then((data: any) => {
      if (data?.currentUrl) {
        setCurrentUrl(data.currentUrl)
        const embed = toEmbedUrl(data.currentUrl)
        if (embed) window.api.musicPlay(embed)
      }
    })
    return () => { window.api.musicStop() }
  }, [])

  const play = () => {
    const embed = toEmbedUrl(inputUrl)
    if (!embed) {
      setError(true)
      return
    }
    setError(false)
    setCurrentUrl(inputUrl.trim())
    window.api.saveMusic({ currentUrl: inputUrl.trim() })
    window.api.musicPlay(embed)
    setInputUrl('')
  }

  const stop = () => {
    setCurrentUrl(null)
    window.api.saveMusic({ currentUrl: null })
    window.api.musicStop()
  }

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') play()
  }

  const embedUrl = currentUrl ? toEmbedUrl(currentUrl) : null

  return (
    <div className={`music-view${isActive ? '' : ' music-hidden'}`}>
      <div className="music-input-row">
        <input
          className={`music-input${error ? ' error' : ''}`}
          value={inputUrl}
          onChange={e => { setInputUrl(e.target.value); setError(false) }}
          onKeyDown={handleKeyDown}
          placeholder="YouTube 링크 붙여넣기"
        />
        <button className="music-play-btn" onClick={play}>▶</button>
      </div>
      {error && <div className="music-error">유효한 YouTube 링크가 아니에요</div>}

      {currentUrl ? (
        <div className="music-now-playing">
          <div className="music-indicator">
            <span className="music-pulse">♪</span>
            <span>재생 중 · 반복</span>
          </div>
          <div className="music-current-url" title={currentUrl}>{currentUrl}</div>
          <button className="music-stop-btn" onClick={stop}>정지</button>
        </div>
      ) : (
        <div className="music-empty">
          YouTube 링크를 붙여넣고 Enter<br />
          <span className="music-empty-sub">영상은 숨겨지고 오디오만 반복 재생됩니다</span>
        </div>
      )}

    </div>
  )
}
