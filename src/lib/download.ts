import { prepareCanvas, renderSlide } from './render'
import { downloadName, zipName, type Deck } from './slide'
import type { ThemePreset, WatermarkMode } from './theme'
import { zipBlob, type ZipEntry } from './zip'

export interface DownloadOptions {
  deck: Deck
  theme: ThemePreset
  source: string
  showSource: boolean
  showPage: boolean
  watermark: WatermarkMode
  disclosureOn: boolean
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob)
      else reject(new Error('PNG를 만들지 못했습니다.'))
    }, 'image/png')
  })
}

export function saveBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 4000)
}

export async function downloadCurrent(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  const blob = await canvasToBlob(canvas)
  saveBlob(blob, filename)
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms))
}

function renderToCanvas(canvas: HTMLCanvasElement, options: DownloadOptions, index: number): void {
  const ctx = prepareCanvas(canvas, options.deck)
  renderSlide(ctx, {
    deck: options.deck,
    plan: options.deck.plans[index],
    index,
    theme: options.theme,
    source: options.source,
    showSource: options.showSource,
    showPage: options.showPage,
    watermark: options.watermark,
    disclosureOn: options.disclosureOn,
  })
}

/** 전체 장을 1번부터 차례로 렌더링해 PNG로 저장한다. */
export async function downloadAll(options: DownloadOptions): Promise<number> {
  const { deck } = options
  const canvas = document.createElement('canvas')
  let saved = 0
  for (let index = 0; index < deck.plans.length; index += 1) {
    renderToCanvas(canvas, options, index)
    const blob = await canvasToBlob(canvas)
    saveBlob(blob, downloadName(index, deck.total, deck.metrics.ratio))
    saved += 1
    // 브라우저가 연속 다운로드를 하나로 묶지 않도록 사이를 둔다.
    if (index < deck.plans.length - 1) await wait(420)
  }
  return saved
}

/**
 * 전체 장을 ZIP 한 파일로 묶어 저장한다.
 * 휴대폰(카톡 인앱·사파리·크롬)에서 연속 다운로드가 막힐 때 쓸 수 있는 길이다.
 */
export async function downloadAllZip(
  options: DownloadOptions,
): Promise<{ count: number; filename: string; bytes: number }> {
  const { deck } = options
  const canvas = document.createElement('canvas')
  const entries: ZipEntry[] = []
  for (let index = 0; index < deck.plans.length; index += 1) {
    renderToCanvas(canvas, options, index)
    const blob = await canvasToBlob(canvas)
    const buffer = await blob.arrayBuffer()
    entries.push({ name: downloadName(index, deck.total, deck.metrics.ratio), data: new Uint8Array(buffer) })
  }
  const filename = zipName(deck.total, deck.metrics.ratio)
  const blob = zipBlob(entries)
  saveBlob(blob, filename)
  return { count: entries.length, filename, bytes: blob.size }
}
