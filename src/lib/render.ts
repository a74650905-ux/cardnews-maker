import type { Deck, SlidePlan } from './slide'
import { pageLabel } from './slide'
import { FREE_WATERMARK_HINT, type ThemePreset, type WatermarkMode } from './theme'

export interface RenderOptions {
  deck: Deck
  plan: SlidePlan
  index: number
  theme: ThemePreset
  source: string
  showSource: boolean
  showPage: boolean
  watermark: WatermarkMode
  disclosureOn: boolean
  productName?: string
}

function font(weight: 400 | 600 | 700, px: number): string {
  return `${weight} ${px}px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`
}

/**
 * 미리보기와 저장 PNG 가 같은 픽셀을 쓰도록, 이 함수 하나가 실제 해상도 캔버스에 그린다.
 */
export function renderSlide(ctx: CanvasRenderingContext2D, options: RenderOptions): void {
  const { deck, plan, index, theme, source, showSource, showPage, watermark, disclosureOn } = options
  const { metrics } = deck
  const { ratio } = metrics
  const margin = ratio.margin
  const contentRight = ratio.width - margin

  ctx.save()
  ctx.clearRect(0, 0, ratio.width, ratio.height)
  ctx.fillStyle = theme.bg
  ctx.fillRect(0, 0, ratio.width, ratio.height)

  let bodyTop = metrics.bodyTopRest

  if (plan.titleOn && plan.titleLines.length > 0) {
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    ctx.fillStyle = theme.text
    ctx.font = font(700, metrics.titlePx)
    plan.titleLines.forEach((line, lineIndex) => {
      ctx.fillText(line, margin, metrics.contentTop + lineIndex * metrics.titleLineHeight)
    })
    const ruleY = metrics.contentTop + plan.titleLines.length * metrics.titleLineHeight + 18
    ctx.fillStyle = theme.accent
    ctx.fillRect(margin, ruleY, 88, 4)
    bodyTop = metrics.bodyTopFirst
  } else {
    // 이어지는 장에는 짧은 강조선만 두어 같은 카드임을 알아보게 한다.
    ctx.fillStyle = theme.accent
    ctx.fillRect(margin, metrics.contentTop, 56, 4)
  }

  if (plan.bodyLines.length > 0) {
    const blockHeight = plan.bodyLines.length * metrics.lineHeight
    // 장마다 정해진 아래 끝을 기준으로 가운데를 잡는다. (CTA는 마지막 장만 자리를 비운다)
    const available = Math.max(0, plan.bottom - bodyTop)
    const start = bodyTop + Math.max(0, (available - blockHeight) / 2)
    ctx.fillStyle = theme.text
    ctx.font = font(400, metrics.bodyPx)
    ctx.textAlign = 'left'
    ctx.textBaseline = 'top'
    plan.bodyLines.forEach((line, lineIndex) => {
      ctx.fillText(line, margin, start + lineIndex * metrics.lineHeight)
    })
  }

  /* 마지막 장에만 저장·팔로우 유도 문구를 앉힌다. */
  if (plan.cta && deck.ctaLines.length > 0) {
    ctx.strokeStyle = theme.line
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(margin, metrics.ctaRuleY)
    ctx.lineTo(contentRight, metrics.ctaRuleY)
    ctx.stroke()

    ctx.font = font(600, metrics.ctaPx)
    ctx.fillStyle = theme.accent
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    deck.ctaLines.forEach((line, lineIndex) => {
      ctx.fillText(line, ratio.width / 2, metrics.ctaTextTop + lineIndex * metrics.ctaLineHeight)
    })
  }

  if (disclosureOn && deck.disclosureLines.length > 0) {
    ctx.font = font(600, metrics.disclosurePx)
    ctx.fillStyle = theme.muted
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.globalAlpha = 0.92
    deck.disclosureLines.forEach((line, lineIndex) => {
      ctx.fillText(line, ratio.width / 2, metrics.disclosureBaseline - lineIndex * metrics.disclosurePx * 1.3)
    })
    ctx.globalAlpha = 1
  }

  if (showSource || showPage) {
    ctx.strokeStyle = theme.line
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.moveTo(margin, metrics.footerRuleY)
    ctx.lineTo(contentRight, metrics.footerRuleY)
    ctx.stroke()

    ctx.font = font(600, metrics.footerPx)
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = theme.muted
    if (showSource && source.trim()) {
      ctx.textAlign = 'left'
      ctx.fillText(source.trim(), margin, metrics.footerBaseline)
    }
    if (showPage) {
      ctx.textAlign = 'right'
      ctx.fillStyle = theme.accent
      ctx.fillText(pageLabel(index, deck.total), contentRight, metrics.footerBaseline)
    }
  }

  if (watermark === 'free') {
    ctx.font = font(600, metrics.watermarkPx)
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.fillStyle = theme.muted
    ctx.globalAlpha = 0.85
    ctx.fillText(
      `${options.productName ?? '큰글씨 카드뉴스'} · 무료 버전 · ${FREE_WATERMARK_HINT}`,
      ratio.width / 2,
      metrics.watermarkBaseline,
    )
    ctx.globalAlpha = 1
  }

  ctx.restore()
}

export function prepareCanvas(canvas: HTMLCanvasElement, deck: Deck): CanvasRenderingContext2D {
  const { width, height } = deck.metrics.ratio
  if (canvas.width !== width) canvas.width = width
  if (canvas.height !== height) canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('캔버스를 그릴 수 없습니다.')
  return ctx
}
