import type { FontStepId, RatioId, SplitMode, ThemeId, WatermarkMode } from './theme'

export interface DraftSettings {
  title: string
  body: string
  source: string
  ratio: RatioId
  fontStep: FontStepId
  theme: ThemeId
  showPage: boolean
  showSource: boolean
  watermark: WatermarkMode
  splitMode: SplitMode
  /** 마지막 장 저장·팔로우 유도 문구 */
  ctaOn: boolean
  ctaText: string
  /** 하단 대가성·출처 고지 */
  disclosureOn: boolean
  disclosureText: string
}

export interface StoredDraft extends DraftSettings {
  version: 1
  savedAt: string
}

const KEY = 'cardnews-maker:draft:v1'

export function loadDraft(): StoredDraft | null {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<StoredDraft>
    if (parsed.version !== 1 || typeof parsed.body !== 'string' || typeof parsed.title !== 'string') return null
    return parsed as StoredDraft
  } catch {
    return null
  }
}

export function saveDraft(settings: DraftSettings): boolean {
  try {
    const payload: StoredDraft = { ...settings, version: 1, savedAt: new Date().toISOString() }
    localStorage.setItem(KEY, JSON.stringify(payload))
    return true
  } catch {
    return false
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* 저장소를 쓸 수 없어도 화면은 계속 동작한다. */
  }
}

export function savedTimeLabel(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '자동 저장됨'
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes} 자동 저장`
}
