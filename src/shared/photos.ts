export const MAX_PHOTOS = 40  // 로드맵 한 해에 담을 수 있는 사진 수
export const isPhotoName = (name: unknown): name is string => typeof name === 'string' && /^[0-9a-f-]{36}\.webp$/.test(name)
