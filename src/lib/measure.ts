import type { Measure } from './slide'

let scratch: CanvasRenderingContext2D | null = null

export function scratchContext(): CanvasRenderingContext2D {
  if (!scratch) {
    const canvas = document.createElement('canvas')
    canvas.width = 32
    canvas.height = 32
    const ctx = canvas.getContext('2d')
    if (!ctx) throw new Error('캔버스를 준비할 수 없습니다.')
    scratch = ctx
  }
  return scratch
}

/** 캔버스와 똑같은 폰트·측정으로 줄바꿈을 계산한다. */
export function createMeasurer(ctx: CanvasRenderingContext2D): Measure {
  return (text, fontPx, weight) => {
    ctx.font = `${weight} ${fontPx}px Pretendard, "Apple SD Gothic Neo", "Malgun Gothic", sans-serif`
    return ctx.measureText(text).width
  }
}
