import {
  BODY_LINE_HEIGHT,
  CTA_LINE_HEIGHT,
  TITLE_LINE_HEIGHT,
  ctaPxFor,
  footerPxFor,
  titlePxFor,
  watermarkPxFor,
  type RatioSpec,
  type SplitMode,
  type WatermarkMode,
} from './theme'

export type Measure = (text: string, fontPx: number, weight: 400 | 600 | 700) => number

export interface SlidePlan {
  /** 이 장에 제목을 그리는지 (첫 장만 true) */
  titleOn: boolean
  titleLines: string[]
  bodyLines: string[]
  /** 같은 문단이 길어서 이어지는 장인지 */
  continues: boolean
  /** 이 장이 마지막 장이라 저장·팔로우 문구를 그리는지 */
  cta: boolean
  /** 이 장 본문을 세로 가운데에 앉힐 때 쓰는 아래 끝 (마지막 장만 CTA 자리만큼 짧다) */
  bottom: number
}

export interface DeckMetrics {
  ratio: RatioSpec
  titlePx: number
  bodyPx: number
  footerPx: number
  watermarkPx: number
  ctaPx: number
  disclosurePx: number
  lineHeight: number
  titleLineHeight: number
  ctaLineHeight: number
  ctaHeight: number
  contentWidth: number
  contentTop: number
  /** 본문이 실제로 들어갈 수 있는 아래 끝 (고지 문구 자리까지 뺀 값) */
  contentBottom: number
  /** 마지막 장에서 CTA 자리를 빼고 남는 아래 끝 */
  lastBottom: number
  /** 본문 덩어리를 세로 가운데에 앉힐 때 쓰는 아래 끝 (CTA는 마지막 장에만 영향을 준다) */
  bodyAreaBottom: number
  bodyTopFirst: number
  bodyTopRest: number
  footerBaseline: number
  footerRuleY: number
  disclosureBaseline: number
  ctaRuleY: number
  ctaTextTop: number
  watermarkBaseline: number
  maxLinesFirst: number
  maxLinesRest: number
}

export interface Deck {
  plans: SlidePlan[]
  metrics: DeckMetrics
  titleLines: string[]
  /** 마지막 장에만 그리는 저장·팔로우 문구 (한 줄로 다듬은 값) */
  ctaLines: string[]
  /** 하단 대가성·출처 고지 (한 줄로 다듬은 값) */
  disclosureLines: string[]
  total: number
}

export interface BuildDeckInput {
  title: string
  body: string
  ratio: RatioSpec
  bodyPx: number
  splitMode: SplitMode
  showSource: boolean
  showPage: boolean
  watermark: WatermarkMode
  ctaOn: boolean
  ctaText: string
  disclosureOn: boolean
  disclosureText: string
  measure: Measure
}

/** 빈 줄 기준(문단마다 한 장) 또는 줄바꿈 기준(한 줄마다 한 장)으로 글을 나눈다. */
export function splitBody(body: string, mode: SplitMode): string[] {
  const normalized = body.replace(/\r\n?/g, '\n').replace(/\t/g, '  ')
  const pieces = mode === 'blank' ? normalized.split(/\n[ \t]*\n+/) : normalized.split(/\n+/)
  return pieces
    .map((piece) =>
      piece
        .split('\n')
        .map((line) => line.replace(/[ \t]+$/g, '').trimStart())
        .join('\n')
        .replace(/^\n+|\n+$/g, ''),
    )
    .filter((piece) => piece.trim().length > 0)
}

function charWidth(char: string, fontPx: number): number {
  return char === ' ' ? fontPx * 0.3 : fontPx * 0.96
}

/** 캔버스 measureText 없이도 같은 규칙을 검사할 수 있는 근사 측정기 (smoke 전용) */
export function approximateMeasure(text: string, fontPx: number): number {
  return Array.from(text).reduce((sum, char) => sum + charWidth(char, fontPx), 0)
}

/** 한 줄(강제 줄바꿈으로 나뉜 구간)을 폭에 맞춰 자른다. */
function wrapSegment(
  line: string,
  maxWidth: number,
  fontPx: number,
  measure: Measure,
  weight: 400 | 600 | 700,
): string[] {
  const lines: string[] = []
  let current = ''
  for (const token of line.split(/\s+/).filter(Boolean)) {
    const candidate = current ? `${current} ${token}` : token
    if (measure(candidate, fontPx, weight) <= maxWidth) {
      current = candidate
      continue
    }
    if (current) {
      lines.push(current)
      current = ''
    }
    let word = token
    while (measure(word, fontPx, weight) > maxWidth && word.length > 1) {
      let cut = 1
      while (cut < word.length && measure(word.slice(0, cut + 1), fontPx, weight) <= maxWidth) cut += 1
      lines.push(word.slice(0, cut))
      word = word.slice(cut)
    }
    current = word
  }
  if (current) lines.push(current)
  return lines
}

/**
 * 마지막 줄에 한두 음절만 남는 고아 줄이 생기면
 * 직전 줄의 끝 어절을 마지막 줄로 내려 두 줄의 무게를 맞춘다.
 * 어절 가운데를 끊거나 폭을 넘기지 않고, 직전 줄에 어절이 하나뿐이면 그대로 둔다.
 */
function balanceTail(
  lines: string[],
  maxWidth: number,
  fontPx: number,
  measure: Measure,
  weight: 400 | 600 | 700,
): void {
  if (lines.length < 2) return
  const lastIndex = lines.length - 1
  const last = lines[lastIndex]
  const prev = lines[lastIndex - 1]
  if (!last || !prev) return

  const lastWidth = measure(last, fontPx, weight)
  const prevWidth = measure(prev, fontPx, weight)
  // 직전 줄이 거의 다 찼는데 마지막 줄만 짧게 남은 경우만 손댄다.
  if (prevWidth < maxWidth * 0.6) return
  if (lastWidth >= maxWidth * 0.4 || lastWidth >= prevWidth * 0.5) return

  const words = prev.split(' ')
  if (words.length < 2) return

  // 한 어절씩 내려 보며 고아 줄이 풀리는 첫 지점에서 멈춘다.
  for (let moved = 1; moved < words.length; moved += 1) {
    const nextPrev = words.slice(0, words.length - moved).join(' ')
    const nextLast = `${words.slice(words.length - moved).join(' ')} ${last}`
    if (!nextPrev || measure(nextLast, fontPx, weight) > maxWidth) break
    lines[lastIndex - 1] = nextPrev
    lines[lastIndex] = nextLast
    if (measure(nextLast, fontPx, weight) >= maxWidth * 0.4) break
  }
}

/**
 * 글을 폭에 맞춰 줄로 나눈다. \n 은 강제 줄바꿈, 공백에서 우선 나누고
 * 한 단어가 폭보다 길면 글자 단위로 자른다.
 * 마지막 줄이 한두 음절만 남는 고아 줄이면 어절 단위로 균형을 보정한다.
 */
export function wrapText(
  text: string,
  maxWidth: number,
  fontPx: number,
  measure: Measure,
  weight: 400 | 600 | 700 = 400,
): string[] {
  const lines: string[] = []
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim()
    if (!line) {
      if (lines.length > 0 && lines[lines.length - 1] !== '') lines.push('')
      continue
    }

    const segment = wrapSegment(line, maxWidth, fontPx, measure, weight)
    balanceTail(segment, maxWidth, fontPx, measure, weight)
    lines.push(...segment)
  }

  while (lines.length > 0 && lines[lines.length - 1] === '') lines.pop()
  return lines
}

function chunkLines(lines: string[], firstMax: number, restMax: number): string[][] {
  const chunks: string[][] = []
  let cursor = 0
  let max = Math.max(2, firstMax)
  while (cursor < lines.length) {
    let take = Math.min(max, lines.length - cursor)
    const remaining = lines.length - cursor - take
    // 마지막 장에 한 줄만 남는 어색한 경우를 피한다.
    if (remaining === 1 && take > 2) take -= 1
    chunks.push(lines.slice(cursor, cursor + take))
    cursor += take
    max = Math.max(2, restMax)
  }
  return chunks
}

export function computeMetrics(input: {
  ratio: RatioSpec
  bodyPx: number
  watermark: WatermarkMode
  titleLineCount: number
  ctaOn?: boolean
  disclosureOn?: boolean
}): DeckMetrics {
  const { ratio, bodyPx, watermark, titleLineCount, ctaOn = false, disclosureOn = false } = input
  const margin = ratio.margin
  const titlePx = titlePxFor(bodyPx)
  const footerPx = footerPxFor(bodyPx)
  const watermarkPx = watermarkPxFor(bodyPx)
  const ctaPx = ctaPxFor(bodyPx)
  const disclosurePx = Math.round(footerPx * 0.86)
  const lineHeight = Math.round(bodyPx * BODY_LINE_HEIGHT)
  const titleLineHeight = Math.round(titlePx * TITLE_LINE_HEIGHT)
  const ctaLineHeight = Math.round(ctaPx * CTA_LINE_HEIGHT)
  const contentWidth = ratio.width - margin * 2
  const contentTop = margin
  const watermarkBaseline = ratio.height - margin
  const footerBaseline = watermarkBaseline - (watermark === 'free' ? watermarkPx * 1.85 : 0)
  const footerRuleY = footerBaseline - footerPx * 1.32
  const disclosureBaseline = footerRuleY - footerPx * 0.6
  // 고지 문구는 출처 줄 위에 한 줄 더 앉으므로 본문 아래 끝을 그만큼 올린다.
  const bodyAreaBottom = disclosureOn
    ? disclosureBaseline - footerPx * 0.95
    : footerBaseline - footerPx * 1.6
  const ctaHeight = ctaOn ? ctaLineHeight + 40 : 0
  const contentBottom = bodyAreaBottom
  const lastBottom = bodyAreaBottom - ctaHeight
  const ctaRuleY = lastBottom + 16
  const ctaTextTop = ctaRuleY + 12
  const titleBlock = titleLineCount > 0 ? titleLineCount * titleLineHeight + 50 : 0
  const bodyTopFirst = contentTop + titleBlock
  const bodyTopRest = contentTop + 30

  const maxLinesFirst = Math.floor((contentBottom - bodyTopFirst) / lineHeight)
  const maxLinesRest = Math.floor((contentBottom - bodyTopRest) / lineHeight)

  return {
    ratio,
    titlePx,
    bodyPx,
    footerPx,
    watermarkPx,
    ctaPx,
    disclosurePx,
    lineHeight,
    titleLineHeight,
    ctaLineHeight,
    ctaHeight,
    contentWidth,
    contentTop,
    contentBottom,
    lastBottom,
    bodyAreaBottom,
    bodyTopFirst,
    bodyTopRest,
    footerBaseline,
    footerRuleY,
    disclosureBaseline,
    ctaRuleY,
    ctaTextTop,
    watermarkBaseline,
    maxLinesFirst: Math.max(1, maxLinesFirst),
    maxLinesRest: Math.max(2, maxLinesRest),
  }
}

/** 여러 줄로 넘어갈 문구는 첫 줄만 남기고 말줄임표로 다듬는다. */
function singleLine(text: string, width: number, fontPx: number, measure: Measure, weight: 400 | 600 | 700): string[] {
  const trimmed = text.trim()
  if (!trimmed) return []
  const lines = wrapText(trimmed, width, fontPx, measure, weight)
  if (lines.length <= 1) return lines
  return [ellipsisLine(lines[0])]
}

/**
 * 제목 줄이 조판 한도를 넘을 때 끝 글자 하나를 떼고 말줄임표를 붙인다.
 * 잘린 자리에 공백이 남으면 `제목 …` 처럼 벌어지므로 반드시 털어낸다.
 */
export function ellipsisLine(line: string): string {
  return `${line.slice(0, -1).trimEnd()}…`
}

/**
 * 제목·본문을 실제 캔버스 픽셀 기준으로 조판해 장별 계획을 만든다.
 * 빈 줄로 나눈 문단은 각각 새 장이 되고, 한 문단이 한 장에 안 들어가면 이어서 나눈다.
 */
export function buildDeck(input: BuildDeckInput): Deck {
  const { title, body, ratio, bodyPx, splitMode, watermark, measure, ctaOn, ctaText, disclosureOn, disclosureText } =
    input
  const trimmedTitle = title.trim()
  const margin = ratio.margin
  const contentWidth = ratio.width - margin * 2
  const titlePx = titlePxFor(bodyPx)
  const ctaPx = ctaPxFor(bodyPx)
  const disclosurePx = Math.round(footerPxFor(bodyPx) * 0.86)
  const ctaLines = ctaOn ? singleLine(ctaText, contentWidth, ctaPx, measure, 600) : []
  const disclosureLines = disclosureOn ? singleLine(disclosureText, contentWidth, disclosurePx, measure, 600) : []
  // 문구가 비어 있으면 자리도 비워 두지 않는다.
  const ctaActive = ctaLines.length > 0
  const disclosureActive = disclosureLines.length > 0
  const wrappedTitle = trimmedTitle ? wrapText(trimmedTitle, contentWidth, titlePx, measure, 700) : []
  const provisional = computeMetrics({
    ratio,
    bodyPx,
    watermark,
    titleLineCount: 0,
    ctaOn: ctaActive,
    disclosureOn: disclosureActive,
  })
  // 제목이 너무 길어 본문 자리를 다 먹으면, 본문 두 줄은 남기고 제목을 줄임표로 자른다.
  const titleRoom = provisional.contentBottom - provisional.contentTop - 50
  const maxTitleLines = Math.max(
    1,
    Math.floor((titleRoom - provisional.lineHeight * 2) / provisional.titleLineHeight),
  )
  const titleLines =
    wrappedTitle.length > maxTitleLines
      ? [...wrappedTitle.slice(0, maxTitleLines - 1), ellipsisLine(wrappedTitle[maxTitleLines - 1])]
      : wrappedTitle

  const metrics = computeMetrics({
    ratio,
    bodyPx,
    watermark,
    titleLineCount: titleLines.length,
    ctaOn: ctaActive,
    disclosureOn: disclosureActive,
  })
  const blocks = splitBody(body, splitMode)
  const plans: SlidePlan[] = []
  const baseBottom = metrics.contentBottom

  if (blocks.length === 0) {
    plans.push({
      titleOn: titleLines.length > 0,
      titleLines,
      bodyLines: [],
      continues: false,
      cta: ctaActive,
      bottom: ctaActive ? metrics.lastBottom : baseBottom,
    })
    return { plans, metrics, titleLines, ctaLines, disclosureLines, total: 1 }
  }

  blocks.forEach((block, blockIndex) => {
    const lines = wrapText(block, contentWidth, bodyPx, measure)
    const firstMax = blockIndex === 0 ? metrics.maxLinesFirst : metrics.maxLinesRest
    const chunks = chunkLines(lines, firstMax, metrics.maxLinesRest)
    chunks.forEach((chunk, chunkIndex) => {
      const isFirstSlide = blockIndex === 0 && chunkIndex === 0
      plans.push({
        titleOn: isFirstSlide && titleLines.length > 0,
        titleLines: isFirstSlide ? titleLines : [],
        bodyLines: chunk,
        continues: chunkIndex > 0,
        cta: false,
        bottom: baseBottom,
      })
    })
  })

  plans.forEach((plan) => {
    plan.bottom = baseBottom
  })

  // 저장·팔로우 문구는 맨 마지막 장에만 붙인다. 그만큼 본문 자리가 줄어 넘치는 줄은 새 장으로 넘긴다.
  if (plans.length > 0 && ctaActive) {
    const last = plans[plans.length - 1]
    const top = last.titleOn ? metrics.bodyTopFirst : metrics.bodyTopRest
    const capacity = Math.max(1, Math.floor((metrics.lastBottom - top) / metrics.lineHeight))
    if (last.bodyLines.length > capacity) {
      let rest = last.bodyLines.slice(capacity)
      last.bodyLines = last.bodyLines.slice(0, capacity)
      const restCapacity = Math.max(1, Math.floor((metrics.lastBottom - metrics.bodyTopRest) / metrics.lineHeight))
      while (rest.length > 0) {
        const take = rest.slice(0, restCapacity)
        plans.push({
          titleOn: false,
          titleLines: [],
          bodyLines: take,
          continues: true,
          cta: false,
          bottom: metrics.lastBottom,
        })
        rest = rest.slice(take.length)
      }
    }
    plans[plans.length - 1].cta = true
    plans[plans.length - 1].bottom = metrics.lastBottom
  }

  return { plans, metrics, titleLines, ctaLines, disclosureLines, total: plans.length }
}

export function pageLabel(index: number, total: number): string {
  return `${index + 1} / ${total}`
}

export function downloadName(index: number, total: number, ratio: RatioSpec): string {
  const order = String(index + 1).padStart(2, '0')
  const count = String(total).padStart(2, '0')
  return `cardnews-${order}of${count}-${ratio.width}x${ratio.height}.png`
}

/** 여러 장을 한 파일로 받을 때의 ZIP 이름 */
export function zipName(total: number, ratio: RatioSpec): string {
  const count = String(total).padStart(2, '0')
  return `cardnews-${count}slides-${ratio.width}x${ratio.height}.zip`
}
