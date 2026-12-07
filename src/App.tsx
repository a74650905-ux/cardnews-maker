import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { EditorPanel } from './components/EditorPanel'
import { PreviewPanel } from './components/PreviewPanel'
import { CardMark } from './components/Icons'
import { downloadAll, downloadAllZip, downloadCurrent } from './lib/download'
import { hasIntakeText, readIntake } from './lib/intake'
import { createMeasurer, scratchContext } from './lib/measure'
import { prepareCanvas, renderSlide } from './lib/render'
import { SAMPLES, isSampleSource, type Sample } from './lib/samples'
import { buildDeck, downloadName } from './lib/slide'
import { clearDraft, loadDraft, saveDraft, savedTimeLabel, type DraftSettings, type StoredDraft } from './lib/storage'
import {
  DEFAULT_CTA,
  DEFAULT_DISCLOSURE,
  FONT_STEPS,
  RATIOS,
  THEME_BY_ID,
  formatRatio,
  themeContrast,
} from './lib/theme'

function settingsFromSample(sample: Sample): DraftSettings {
  return {
    title: sample.title,
    body: sample.body,
    source: sample.source,
    ratio: sample.ratio,
    fontStep: sample.fontStep,
    theme: sample.theme,
    showPage: true,
    showSource: true,
    watermark: 'free',
    splitMode: 'blank',
    ctaOn: true,
    ctaText: DEFAULT_CTA,
    disclosureOn: false,
    disclosureText: DEFAULT_DISCLOSURE,
  }
}

const DEFAULT_SETTINGS = settingsFromSample(SAMPLES[0])

/** v2에서 저장한 최근 작업에는 v3 설정이 없으므로 기본값으로 채운다. */
function settingsFromDraft(draft: StoredDraft): DraftSettings {
  const saved = draft as Partial<DraftSettings>
  return {
    title: typeof saved.title === 'string' ? saved.title : '',
    body: typeof saved.body === 'string' ? saved.body : '',
    source: typeof saved.source === 'string' ? saved.source : '',
    ratio: saved.ratio ?? DEFAULT_SETTINGS.ratio,
    fontStep: saved.fontStep ?? DEFAULT_SETTINGS.fontStep,
    theme: saved.theme ?? DEFAULT_SETTINGS.theme,
    showPage: typeof saved.showPage === 'boolean' ? saved.showPage : DEFAULT_SETTINGS.showPage,
    showSource: typeof saved.showSource === 'boolean' ? saved.showSource : DEFAULT_SETTINGS.showSource,
    watermark: saved.watermark ?? DEFAULT_SETTINGS.watermark,
    splitMode: saved.splitMode ?? DEFAULT_SETTINGS.splitMode,
    ctaOn: typeof saved.ctaOn === 'boolean' ? saved.ctaOn : DEFAULT_SETTINGS.ctaOn,
    ctaText: typeof saved.ctaText === 'string' ? saved.ctaText : DEFAULT_SETTINGS.ctaText,
    disclosureOn: typeof saved.disclosureOn === 'boolean' ? saved.disclosureOn : DEFAULT_SETTINGS.disclosureOn,
    disclosureText: typeof saved.disclosureText === 'string' ? saved.disclosureText : DEFAULT_SETTINGS.disclosureText,
  }
}

export default function App() {
  /* 말결 등에서 주소로 넘어온 글은 최근 작업보다 먼저 적용한다. */
  const [intake] = useState(() => readIntake(window.location.search, window.location.hash))
  const [initial] = useState(() => {
    if (intake) {
      return {
        settings: { ...DEFAULT_SETTINGS, ...intake },
        flash: hasIntakeText(intake)
          ? '말결에서 넘어온 글을 불러왔어요. 출처를 내 아이디로 바꾸고 미리보기를 확인하세요.'
          : '말결에서 넘어온 카드 설정을 적용했어요.',
      }
    }
    const draft = loadDraft()
    if (!draft) return { settings: DEFAULT_SETTINGS, flash: '' }
    return { settings: settingsFromDraft(draft), flash: '최근 작업을 불러왔어요.' }
  })
  const [settings, setSettings] = useState<DraftSettings>(initial.settings)
  const [slideIndex, setSlideIndex] = useState(0)
  const [fontsReady, setFontsReady] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [saveFailed, setSaveFailed] = useState(false)
  const [flash, setFlash] = useState(initial.flash)
  const [busy, setBusy] = useState(false)
  const [askReset, setAskReset] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const measureCtx = useMemo(() => scratchContext(), [])
  const measurer = useMemo(() => createMeasurer(measureCtx), [measureCtx])

  const ratio = RATIOS[settings.ratio]
  const bodyPx = ratio.body[settings.fontStep]
  const theme = THEME_BY_ID[settings.theme]
  const contrast = themeContrast(theme)
  const fontName = FONT_STEPS.find((step) => step.id === settings.fontStep)?.name ?? '보통'

  const deck = useMemo(
    () =>
      buildDeck({
        title: settings.title,
        body: settings.body,
        ratio,
        bodyPx,
        splitMode: settings.splitMode,
        showSource: settings.showSource,
        showPage: settings.showPage,
        watermark: settings.watermark,
        ctaOn: settings.ctaOn,
        ctaText: settings.ctaText,
        disclosureOn: settings.disclosureOn,
        disclosureText: settings.disclosureText,
        measure: measurer,
      }),
    [
      settings.title,
      settings.body,
      settings.splitMode,
      settings.showSource,
      settings.showPage,
      settings.watermark,
      settings.ctaOn,
      settings.ctaText,
      settings.disclosureOn,
      settings.disclosureText,
      ratio,
      bodyPx,
      measurer,
      fontsReady,
    ],
  )

  const activeSample =
    SAMPLES.find(
      (sample) =>
        sample.title === settings.title && sample.body === settings.body && sample.source === settings.source,
    )?.id ?? null

  const update = useCallback(<K extends keyof DraftSettings>(key: K, value: DraftSettings[K]) => {
    setSettings((prev) => ({ ...prev, [key]: value }))
  }, [])

  /* 폰트가 준비된 뒤 캔버스 측정을 다시 해야 미리보기와 저장본이 같아진다. */
  useEffect(() => {
    let alive = true
    const loadFonts = async () => {
      try {
        await Promise.all([
          document.fonts.load('400 54px Pretendard'),
          document.fonts.load('600 24px Pretendard'),
          document.fonts.load('700 76px Pretendard'),
        ])
        await document.fonts.ready
      } catch {
        /* 폰트를 못 받아도 기본 글꼴로 그린다. */
      }
      if (alive) setFontsReady(true)
    }
    loadFonts()
    return () => {
      alive = false
    }
  }, [])

  /* 받은 링크를 그대로 두면 새로고침할 때마다 수신 글이 다시 덮어쓰므로 주소를 비운다. */
  useEffect(() => {
    if (!intake) return
    window.history.replaceState(null, '', window.location.pathname)
  }, [intake])

  /* 이미 열린 탭에 해시 링크(#title=…)로 다시 들어와도 그 글을 받는다. */
  useEffect(() => {
    const onHashChange = () => {
      const next = readIntake(window.location.search, window.location.hash)
      if (!next) return
      setSettings((prev) => ({ ...prev, ...next }))
      setSlideIndex(0)
      setFlash(
        hasIntakeText(next)
          ? '말결에서 넘어온 글을 불러왔어요. 출처를 내 아이디로 바꾸고 미리보기를 확인하세요.'
          : '말결에서 넘어온 카드 설정을 적용했어요.',
      )
      window.history.replaceState(null, '', window.location.pathname)
    }
    window.addEventListener('hashchange', onHashChange)
    return () => window.removeEventListener('hashchange', onHashChange)
  }, [])

  useEffect(() => {
    setSlideIndex((current) => Math.min(current, Math.max(0, deck.total - 1)))
  }, [deck.total])

  /* 미리보기 캔버스는 항상 실제 저장 해상도로 그린다. */
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = prepareCanvas(canvas, deck)
    const index = Math.min(slideIndex, deck.total - 1)
    const plan = deck.plans[index]
    if (!plan) return
    renderSlide(ctx, {
      deck,
      plan,
      index,
      theme,
      source: settings.source,
      showSource: settings.showSource,
      showPage: settings.showPage,
      watermark: settings.watermark,
      disclosureOn: settings.disclosureOn,
    })
  }, [deck, slideIndex, theme, settings.source, settings.showSource, settings.showPage, settings.watermark, settings.disclosureOn])

  /* 최근 작업 자동 저장 */
  useEffect(() => {
    const timer = window.setTimeout(() => {
      const ok = saveDraft(settings)
      setSaveFailed(!ok)
      if (ok) setSavedAt(new Date().toISOString())
    }, 450)
    return () => window.clearTimeout(timer)
  }, [settings])

  useEffect(() => {
    if (!flash) return
    const timer = window.setTimeout(() => setFlash(''), 7000)
    return () => window.clearTimeout(timer)
  }, [flash])

  /* 입력 중이 아닐 때 좌우 방향키로 장을 넘긴다. */
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      const tag = target?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || target?.isContentEditable) return
      if (event.key === 'ArrowRight') {
        setSlideIndex((current) => Math.min(current + 1, deck.total - 1))
      } else if (event.key === 'ArrowLeft') {
        setSlideIndex((current) => Math.max(current - 1, 0))
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deck.total])

  const applySample = (sample: Sample) => {
    setSettings((prev) => ({
      ...prev,
      title: sample.title,
      body: sample.body,
      ratio: sample.ratio,
      fontStep: sample.fontStep,
      theme: sample.theme,
      // 내 아이디를 이미 넣었다면 샘플의 기본 출처로 덮어쓰지 않는다.
      source: prev.source.trim() && !isSampleSource(prev.source) ? prev.source : sample.source,
    }))
    setSlideIndex(0)
    setFlash(`${sample.name} 샘플을 불러왔어요.`)
  }

  const startBlank = () => {
    setSettings((prev) => ({ ...prev, title: '', body: '', source: '' }))
    setSlideIndex(0)
    setFlash('빈 카드로 시작합니다. 글을 넣어 보세요.')
  }

  const resetAll = () => {
    clearDraft()
    setSettings(DEFAULT_SETTINGS)
    setSlideIndex(0)
    setAskReset(false)
    setFlash('처음 샘플로 되돌렸어요.')
  }

  const handleDownloadCurrent = async () => {
    const canvas = canvasRef.current
    if (!canvas || busy) return
    setBusy(true)
    try {
      await downloadCurrent(canvas, downloadName(slideIndex, deck.total, deck.metrics.ratio))
      setFlash(`${slideIndex + 1}장 PNG를 저장했어요.`)
    } catch {
      setFlash('PNG를 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const downloadOptions = {
    deck,
    theme,
    source: settings.source,
    showSource: settings.showSource,
    showPage: settings.showPage,
    watermark: settings.watermark,
    disclosureOn: settings.disclosureOn,
  }

  const handleDownloadAll = async () => {
    if (busy) return
    setBusy(true)
    try {
      const count = await downloadAll(downloadOptions)
      setFlash(`${count}장 PNG를 차례로 저장했어요.`)
    } catch {
      setFlash('전체 저장이 중간에 멈췄어요. 현재 장부터 다시 저장해 주세요.')
    } finally {
      setBusy(false)
    }
  }

  const handleDownloadZip = async () => {
    if (busy) return
    setBusy(true)
    try {
      const { count } = await downloadAllZip(downloadOptions)
      setFlash(`${count}장을 ZIP 한 파일로 저장했어요. 휴대폰에서는 파일 앱에서 열어 보세요.`)
    } catch {
      setFlash('ZIP을 만들지 못했어요. 잠시 뒤 다시 눌러 주세요.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">
            <CardMark size={30} />
          </span>
          <span className="brand-text">
            <h1>큰글씨 카드뉴스</h1>
            <span>4060이 편하게 읽는 카드·인용 이미지</span>
          </span>
        </div>
        <p className="privacy-note">쓴 글은 서버로 보내지 않고 이 브라우저에서만 처리합니다</p>
        {/* 좁은 화면에서는 미리보기가 입력칸 아래로 내려가므로 바로가기를 둔다. */}
        <a className="preview-jump" href="#preview">
          카드 미리보기 보기
        </a>
      </header>

      <main id="main" className="layout" tabIndex={-1}>
        <EditorPanel
          settings={settings}
          update={update}
          onSample={applySample}
          onBlank={startBlank}
          activeSample={activeSample}
          slideCount={deck.total}
          charCount={settings.body.trim().length}
          savedLabel={savedAt ? savedTimeLabel(savedAt) : null}
          saveFailed={saveFailed}
          askReset={askReset}
          onAskReset={() => setAskReset(true)}
          onCancelReset={() => setAskReset(false)}
          onReset={resetAll}
        />

        <PreviewPanel
          canvasRef={canvasRef}
          ratioName={ratio.name}
          width={ratio.width}
          height={ratio.height}
          fontName={fontName}
          themeName={theme.name}
          bodyPx={bodyPx}
          contrastLabel={formatRatio(contrast.body)}
          total={deck.total}
          slideIndex={slideIndex}
          showPage={settings.showPage}
          showSource={settings.showSource}
          watermark={settings.watermark}
          ctaOn={settings.ctaOn}
          disclosureOn={settings.disclosureOn}
          sampleSource={isSampleSource(settings.source)}
          busy={busy}
          flash={flash}
          onPrev={() => setSlideIndex((current) => Math.max(0, current - 1))}
          onNext={() => setSlideIndex((current) => Math.min(deck.total - 1, current + 1))}
          onSelect={(index) => setSlideIndex(index)}
          onDownloadCurrent={handleDownloadCurrent}
          onDownloadAll={handleDownloadAll}
          onDownloadZip={handleDownloadZip}
        />
      </main>

      <footer className="foot">
        <p>글자 크기를 키우면 한 장에 담기는 줄 수가 줄고, 넘치는 글은 다음 장으로 이어집니다.</p>
        <p>무료 버전은 카드 아래에 작은 워터마크가 남습니다.</p>
      </footer>
    </div>
  )
}
