import type { RefObject } from 'react'
import type { WatermarkMode } from '../lib/theme'
import { DownloadIcon, LeftIcon, RightIcon, ZipIcon } from './Icons'

interface PreviewPanelProps {
  canvasRef: RefObject<HTMLCanvasElement>
  ratioName: string
  width: number
  height: number
  fontName: string
  themeName: string
  bodyPx: number
  contrastLabel: string
  total: number
  slideIndex: number
  showPage: boolean
  showSource: boolean
  watermark: WatermarkMode
  ctaOn: boolean
  disclosureOn: boolean
  sampleSource: boolean
  busy: boolean
  flash: string
  onPrev: () => void
  onNext: () => void
  onSelect: (index: number) => void
  onDownloadCurrent: () => void
  onDownloadAll: () => void
  onDownloadZip: () => void
}

export function PreviewPanel({
  canvasRef,
  ratioName,
  width,
  height,
  fontName,
  themeName,
  bodyPx,
  contrastLabel,
  total,
  slideIndex,
  showPage,
  showSource,
  watermark,
  ctaOn,
  disclosureOn,
  sampleSource,
  busy,
  flash,
  onPrev,
  onNext,
  onSelect,
  onDownloadCurrent,
  onDownloadAll,
  onDownloadZip,
}: PreviewPanelProps) {
  return (
    <aside className="preview-col" id="preview" aria-label="미리보기와 저장">
      <div className="preview-panel">
        <div className="preview-head">
          <h2>미리보기</h2>
          <span className="preview-size">
            {width} × {height}
          </span>
        </div>

        <div className="canvas-frame">
          <canvas
            ref={canvasRef}
            className="preview-canvas"
            data-ratio={ratioName}
            data-width={width}
            data-height={height}
            data-slide={slideIndex + 1}
            data-total={total}
            data-font-px={bodyPx}
            data-theme={themeName}
            data-show-page={showPage ? 'true' : 'false'}
            data-show-source={showSource ? 'true' : 'false'}
            data-watermark={watermark}
            data-cta={ctaOn ? 'true' : 'false'}
            data-disclosure={disclosureOn ? 'true' : 'false'}
            aria-label={`${ratioName} 카드 미리보기, 전체 ${total}장 중 ${slideIndex + 1}장`}
            role="img"
          />
        </div>

        <div className="slide-bar">
          <button type="button" className="icon-btn" onClick={onPrev} disabled={slideIndex === 0} aria-label="이전 장">
            <LeftIcon />
          </button>
          <p className="slide-count" aria-live="polite">
            {slideIndex + 1} <span>/</span> {total}
          </p>
          <button
            type="button"
            className="icon-btn"
            onClick={onNext}
            disabled={slideIndex >= total - 1}
            aria-label="다음 장"
          >
            <RightIcon />
          </button>
        </div>

        <div className="dots" role="group" aria-label="장 선택">
          {Array.from({ length: total }, (_, index) => (
            <button
              key={index}
              type="button"
              className={`dot${index === slideIndex ? ' is-on' : ''}`}
              aria-label={`${index + 1}장 보기`}
              aria-current={index === slideIndex ? 'true' : undefined}
              onClick={() => onSelect(index)}
            />
          ))}
        </div>

        <p className="preview-meta">
          {ratioName} · {fontName} · {themeName} · 본문 {bodyPx}px · 대비 {contrastLabel}
        </p>

        <div className="actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={onDownloadCurrent}
            disabled={busy}
            aria-label="현재 장 PNG 저장"
          >
            <DownloadIcon />
            현재 장 PNG
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={onDownloadAll}
            disabled={busy}
            aria-label={`전체 ${total}장 PNG 저장`}
          >
            전체 {total}장 PNG
          </button>
          <button
            type="button"
            className="btn btn-zip"
            onClick={onDownloadZip}
            disabled={busy}
            aria-label={`전체 ${total}장 ZIP 저장`}
          >
            <ZipIcon />
            ZIP 저장
          </button>
        </div>

        <p className={`flash${!flash && sampleSource ? ' is-warn' : ''}`} role="status" aria-live="polite">
          {flash || (sampleSource ? '샘플 출처예요. 내 아이디로 바꿔 주세요.' : '')}
        </p>

        <p className="preview-tip tip-desktop">
          미리보기와 똑같은 {width}×{height} 픽셀로 저장합니다. 여러 장은 ZIP 한 파일로 받거나 1장부터 차례로 받습니다.
        </p>
        <p className="preview-tip tip-mobile">
          휴대폰은 여러 장이 한꺼번에 막히면 <strong>ZIP 저장</strong>을 눌러 주세요. 카톡·사파리·크롬 모두 한 파일로 받습니다.
        </p>
      </div>
    </aside>
  )
}
