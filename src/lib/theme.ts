export type RatioId = 'square' | 'portrait' | 'wide'
export type FontStepId = 'normal' | 'large' | 'xlarge'
export type ThemeId = 'cream' | 'navy' | 'forest' | 'charcoal' | 'sky'
export type WatermarkMode = 'free' | 'pro'
export type SplitMode = 'blank' | 'line'

export interface RatioSpec {
  id: RatioId
  name: string
  use: string
  width: number
  height: number
  margin: number
  /** 글자 크기 단계별 본문 px (실제 캔버스 픽셀) */
  body: Record<FontStepId, number>
}

export const RATIOS: Record<RatioId, RatioSpec> = {
  square: {
    id: 'square',
    name: '정사각형 1:1',
    use: '인스타 피드',
    width: 1080,
    height: 1080,
    margin: 92,
    body: { normal: 54, large: 64, xlarge: 76 },
  },
  portrait: {
    id: 'portrait',
    name: '세로형 4:5',
    use: '인스타 세로 피드',
    width: 1080,
    height: 1350,
    margin: 96,
    body: { normal: 58, large: 68, xlarge: 82 },
  },
  wide: {
    id: 'wide',
    name: '가로형 16:9',
    use: '블로그·유튜브 썸네일',
    width: 1200,
    height: 675,
    margin: 74,
    body: { normal: 42, large: 48, xlarge: 56 },
  },
}

export const RATIO_LIST: RatioSpec[] = [RATIOS.square, RATIOS.portrait, RATIOS.wide]

export interface FontStepSpec {
  id: FontStepId
  name: string
  hint: string
}

export const FONT_STEPS: FontStepSpec[] = [
  { id: 'normal', name: '보통', hint: '짧은 글에 여유 있게' },
  { id: 'large', name: '크게', hint: '카드뉴스 기본' },
  { id: 'xlarge', name: '아주 크게', hint: '4060 시인성 우선' },
]

export interface ThemePreset {
  id: ThemeId
  name: string
  bg: string
  text: string
  muted: string
  accent: string
  line: string
}

/** 보라 계열·그라디언트 없이, 4060 눈이 편한 저채도 배경과 고대비 글자만 쓴다. */
export const THEMES: ThemePreset[] = [
  { id: 'cream', name: '따뜻한 크림', bg: '#f6efdf', text: '#24211a', muted: '#5b5344', accent: '#9a4a20', line: '#ded5c1' },
  { id: 'navy', name: '딥 네이비', bg: '#16243b', text: '#f4eee1', muted: '#c8bfae', accent: '#e6b877', line: '#33415a' },
  { id: 'forest', name: '포레스트 그린', bg: '#1b382c', text: '#f1efe3', muted: '#c2cdbd', accent: '#d7c48a', line: '#345044' },
  { id: 'charcoal', name: '웜 차콜', bg: '#2a2622', text: '#f5efe5', muted: '#cec4b7', accent: '#e0a070', line: '#453f39' },
  { id: 'sky', name: '라이트 블루', bg: '#e9f1f6', text: '#15303e', muted: '#4c6270', accent: '#1d5e7a', line: '#cbdbe4' },
]

export const THEME_BY_ID: Record<ThemeId, ThemePreset> = Object.fromEntries(
  THEMES.map((theme) => [theme.id, theme]),
) as Record<ThemeId, ThemePreset>

/* ── 캔버스 조판 비율 ───────────────────────────────────── */

export const TITLE_FACTOR = 1.28
export const TITLE_LINE_HEIGHT = 1.26
export const BODY_LINE_HEIGHT = 1.58
export const FOOTER_FACTOR = 0.44
export const WATERMARK_FACTOR = 0.34
export const CTA_FACTOR = 0.52
export const CTA_LINE_HEIGHT = 1.4

/** 무료 버전 워터마크에 함께 남기는 서비스 안내 (프로 전환 유도) */
export const FREE_WATERMARK_HINT = '프로는 워터마크가 없어요'

/** 대가성·출처 고지 문구 기본값 */
export const DEFAULT_DISCLOSURE = '이 글은 제휴·광고를 포함할 수 있습니다'

/** 마지막 장 저장·팔로우 유도 문구 기본값 */
export const DEFAULT_CTA = '도움이 되셨다면 저장·팔로우 해주세요'

export function titlePxFor(bodyPx: number): number {
  return Math.round(bodyPx * TITLE_FACTOR)
}

export function footerPxFor(bodyPx: number): number {
  return Math.max(20, Math.round(bodyPx * FOOTER_FACTOR))
}

export function watermarkPxFor(bodyPx: number): number {
  return Math.max(17, Math.round(bodyPx * WATERMARK_FACTOR))
}

export function ctaPxFor(bodyPx: number): number {
  return Math.max(22, Math.round(bodyPx * CTA_FACTOR))
}

/* ── 대비 계산 (WCAG 2.1) ───────────────────────────────── */

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

export function luminance(hex: string): number {
  const clean = hex.replace('#', '')
  const full = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean
  const r = parseInt(full.slice(0, 2), 16)
  const g = parseInt(full.slice(2, 4), 16)
  const b = parseInt(full.slice(4, 6), 16)
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

export function contrastRatio(a: string, b: string): number {
  const la = luminance(a)
  const lb = luminance(b)
  const [light, dark] = la >= lb ? [la, lb] : [lb, la]
  return (light + 0.05) / (dark + 0.05)
}

export function themeContrast(theme: ThemePreset): { body: number; muted: number; accent: number } {
  return {
    body: contrastRatio(theme.text, theme.bg),
    muted: contrastRatio(theme.muted, theme.bg),
    accent: contrastRatio(theme.accent, theme.bg),
  }
}

export function formatRatio(value: number): string {
  return `${value.toFixed(1)}:1`
}
