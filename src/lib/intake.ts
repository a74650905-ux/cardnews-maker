import { FONT_STEPS, RATIOS, THEMES, type FontStepId, type RatioId, type ThemeId } from './theme'

/**
 * 말결 등 다른 서비스에서 링크로 넘어올 때 쓰는 수신 규격.
 *
 *   ?title=제목&body=첫%20문단%0A%0A둘째%20문단&source=@내아이디
 *   #title=...&body=...   (해시 형태도 같은 규칙)
 *   ?i=abcd1234           (아주 긴 글: 본문은 말결이 같은 브라우저에 두고 열쇠만 넘긴다)
 *
 * 글은 서버로 보내지 않고, 주소에 실린 값만 이 브라우저에서 읽어 미리보기에 채운다.
 */
export interface Intake {
  title?: string
  body?: string
  source?: string
  ratio?: RatioId
  fontStep?: FontStepId
  theme?: ThemeId
}

/** 말결이 긴 글을 넘길 때 쓰는 열쇠 이름 — 두 앱이 같은 주소에 있을 때만 닿는다. */
export const INTAKE_STORE_PREFIX = 'malgyeol.cardnews.intake.'

const RATIO_IDS = new Set<string>(Object.keys(RATIOS))
const FONT_IDS = new Set<string>(FONT_STEPS.map((step) => step.id))
const THEME_IDS = new Set<string>(THEMES.map((theme) => theme.id))

/** 주소에 실린 본문은 %0A 실제 줄바꿈과 '\n' 글자 모두 받아들인다. */
export function normalizeBody(raw: string): string {
  const unified = raw.replace(/\r\n?/g, '\n')
  if (!unified.includes('\n') && unified.includes('\\n')) return unified.replace(/\\n/g, '\n')
  return unified
}

function parseParams(text: string): URLSearchParams | null {
  const clean = text.startsWith('#') ? text.slice(1) : text
  if (!clean.includes('=')) return null
  return new URLSearchParams(clean)
}

function pick(params: URLSearchParams[], keys: string[]): string | undefined {
  for (const source of params) {
    for (const key of keys) {
      const value = source.get(key)
      if (value !== null && value.trim() !== '') return value
    }
  }
  return undefined
}

export function readIntake(search: string, hash: string): Intake | null {
  const params = [parseParams(search), parseParams(hash)].filter((item): item is URLSearchParams => item !== null)
  if (params.length === 0) return null

  const intake: Intake = {}
  const title = pick(params, ['title', '제목'])
  const body = pick(params, ['body', 'text', 'content', '본문'])
  const source = pick(params, ['source', 'author', '출처'])
  const ratio = pick(params, ['ratio', '비율'])
  const fontStep = pick(params, ['fontStep', 'font', '글자크기'])
  const theme = pick(params, ['theme', '테마'])
  const token = pick(params, ['i', 'intake'])

  if (title) intake.title = title.trim().slice(0, 60)
  if (body) intake.body = normalizeBody(body).replace(/^\n+|\n+$/g, '')
  if (source) intake.source = source.trim().slice(0, 40)
  if (ratio && RATIO_IDS.has(ratio)) intake.ratio = ratio as RatioId
  if (fontStep && FONT_IDS.has(fontStep)) intake.fontStep = fontStep as FontStepId
  if (theme && THEME_IDS.has(theme)) intake.theme = theme as ThemeId

  // 주소가 잘려 본문이 없거나 짧으면, 말결이 남긴 사본을 열쇠로 찾아 쓴다.
  if (token) {
    const stored = takeStoredIntake(token)
    if (stored) {
      if ((!intake.body || intake.body.length < 40) && stored.body) {
        intake.body = normalizeBody(stored.body).replace(/^\n+|\n+$/g, '')
      }
      if (!intake.title && stored.title) intake.title = stored.title.slice(0, 60)
    }
  }

  return Object.keys(intake).length > 0 ? intake : null
}

interface StoredIntake {
  title?: string
  body?: string
}

/** 말결이 같은 브라우저에 남긴 사본을 읽고 바로 지운다. (다음에 빈 화면에 되살아나지 않게) */
function takeStoredIntake(token: string): StoredIntake | null {
  if (!/^[a-z0-9]{4,32}$/i.test(token)) return null
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null
    const key = `${INTAKE_STORE_PREFIX}${token}`
    const raw = window.localStorage.getItem(key)
    if (!raw) return null
    window.localStorage.removeItem(key)
    const parsed = JSON.parse(raw) as StoredIntake
    if (typeof parsed.title !== 'string' && typeof parsed.body !== 'string') return null
    return parsed
  } catch {
    return null
  }
}

export function hasIntakeText(intake: Intake | null): boolean {
  return !!intake && ((intake.title?.length ?? 0) > 0 || (intake.body?.length ?? 0) > 0)
}
