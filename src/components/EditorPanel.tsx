import { useEffect, useRef, useState } from 'react'
import { FONT_STEPS, RATIO_LIST, THEMES, type FontStepId, type RatioId, type ThemeId } from '../lib/theme'
import type { DraftSettings } from '../lib/storage'
import { SAMPLES, isSampleSource, type Sample } from '../lib/samples'
import { insertPageBreak } from '../lib/textEdit'
import { CheckIcon, ResetIcon } from './Icons'

interface EditorPanelProps {
  settings: DraftSettings
  update: <K extends keyof DraftSettings>(key: K, value: DraftSettings[K]) => void
  onSample: (sample: Sample) => void
  onBlank: () => void
  activeSample: string | null
  slideCount: number
  charCount: number
  savedLabel: string | null
  saveFailed: boolean
  askReset: boolean
  onAskReset: () => void
  onCancelReset: () => void
  onReset: () => void
}

function Switch({
  id,
  checked,
  onChange,
  labelledBy,
}: {
  id: string
  checked: boolean
  onChange: (next: boolean) => void
  labelledBy: string
}) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-labelledby={labelledBy}
      className={`switch${checked ? ' is-on' : ''}`}
      onClick={() => onChange(!checked)}
    >
      <span className="switch-knob" aria-hidden="true" />
    </button>
  )
}

export function EditorPanel({
  settings,
  update,
  onSample,
  onBlank,
  activeSample,
  slideCount,
  charCount,
  savedLabel,
  saveFailed,
  askReset,
  onAskReset,
  onCancelReset,
  onReset,
}: EditorPanelProps) {
  const bodyRef = useRef<HTMLTextAreaElement>(null)
  const sourceRef = useRef<HTMLInputElement>(null)
  const caretRef = useRef<number | null>(null)
  const [breakNote, setBreakNote] = useState('')
  const sampleSource = isSampleSource(settings.source)

  /* 커서 자리에 빈 줄을 넣고, 다시 그려진 뒤 커서를 새 문단 맨 앞으로 돌려놓는다. */
  const addPageBreak = () => {
    const field = bodyRef.current
    const value = settings.body
    const start = field?.selectionStart ?? value.length
    const end = field?.selectionEnd ?? value.length
    const result = insertPageBreak(value, start, end)
    if (result.text === value) {
      field?.focus()
      field?.setSelectionRange(result.caret, result.caret)
      setBreakNote('이미 빈 줄로 나뉘어 있어요. 아래에 새 글을 쓰면 다음 장이 됩니다.')
      return
    }
    caretRef.current = result.caret
    update('body', result.text)
    setBreakNote('빈 줄을 넣었어요. 이제 다음 글이 새 장이 됩니다.')
 }

  useEffect(() => {
    const caret = caretRef.current
    if (caret === null) return
    caretRef.current = null
    const field = bodyRef.current
    if (!field) return
    field.focus()
    field.setSelectionRange(caret, caret)
  }, [settings.body])

  useEffect(() => {
    if (!breakNote) return
    const timer = window.setTimeout(() => setBreakNote(''), 5000)
    return () => window.clearTimeout(timer)
  }, [breakNote])

  const emphasizeSource = () => {
    const field = sourceRef.current
    if (!field) return
    field.focus()
    field.setSelectionRange(0, field.value.length)
  }

  return (
    <section className="editor" aria-label="카드 만들기">
      <div className="panel panel-write">
        <div className="panel-head">
          <h2>1. 글 넣기</h2>
          <span className="panel-note">
            {charCount}자 · {slideCount}장
          </span>
        </div>

        <div className="field">
          <label htmlFor="title">
            제목 <span className="label-hint">첫 장 위에 크게 들어갑니다</span>
          </label>
          <input
            id="title"
            type="text"
            value={settings.title}
            maxLength={60}
            placeholder="예: 4060을 위한 AI 비서 활용법"
            onChange={(event) => update('title', event.target.value)}
          />
        </div>

        <div className="field">
          <label htmlFor="body">
            본문 <span className="label-hint">빈 줄마다 다음 장으로 나뉩니다</span>
          </label>
          <div className="break-bar">
            <button type="button" className="btn btn-quiet break-btn" onClick={addPageBreak} aria-label="장 나누기">
              + 장 나누기
            </button>
            <p className="break-hint" role="status">
              {breakNote || '커서 자리에 빈 줄을 넣습니다'}
            </p>
          </div>
          <textarea
            id="body"
            ref={bodyRef}
            rows={11}
            value={settings.body}
            placeholder={'카드에 넣을 글을 붙여 넣으세요.\n\n빈 줄을 넣으면 다음 장이 됩니다.'}
            onChange={(event) => update('body', event.target.value)}
          />
          <p className="field-help">
            한 번의 줄바꿈은 같은 장 안에서 줄만 바뀝니다. 글이 길면 한 장에 들어가도록 자동으로 이어서 나눕니다.
          </p>
        </div>

        <div className={`field${sampleSource ? ' field-warn' : ''}`}>
          <label htmlFor="source">
            출처·작성자 <span className="label-hint">카드 아래에 작게 표시</span>
          </label>
          <input
            id="source"
            ref={sourceRef}
            type="text"
            value={settings.source}
            maxLength={40}
            placeholder="@내 아이디"
            onChange={(event) => update('source', event.target.value)}
          />
          {sampleSource && (
            <p className="source-warn" role="status">
              <span>샘플 출처가 그대로 있어요. 저장하면 남의 아이디가 찍히니 내 블로그·인스타 아이디로 바꿔 주세요.</span>
              <button type="button" className="text-btn" onClick={emphasizeSource}>
                내 아이디로 바꾸기
              </button>
            </p>
          )}
        </div>

        <div className="samples">
          <div className="samples-head">
            <p className="samples-label">바로 써 보는 샘플</p>
            <button type="button" className="text-btn" onClick={onBlank}>
              빈 카드로 시작
            </button>
          </div>
          <div className="sample-list">
            {SAMPLES.map((sample) => (
              <button
                key={sample.id}
                type="button"
                className={`sample${activeSample === sample.id ? ' is-active' : ''}`}
                aria-pressed={activeSample === sample.id}
                onClick={() => onSample(sample)}
              >
                <span className="sample-name">
                  {activeSample === sample.id && <CheckIcon className="sample-check" />}
                  {sample.name}
                </span>
                <span className="sample-note">{sample.note}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="panel panel-style">
        <div className="panel-head">
          <h2>2. 모양 고르기</h2>
          <span className="panel-note">4060 눈높이</span>
        </div>

        <fieldset className="style-group">
          <legend>
            비율 <span className="label-hint">저장 픽셀이 달라집니다</span>
          </legend>
          <div className="seg-row">
            {RATIO_LIST.map((ratio) => (
              <button
                key={ratio.id}
                type="button"
                className={`seg${settings.ratio === ratio.id ? ' is-on' : ''}`}
                aria-pressed={settings.ratio === ratio.id}
                onClick={() => update('ratio', ratio.id as RatioId)}
              >
                <span className="seg-label">{ratio.name}</span>
                <span className="seg-hint">{ratio.use}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="style-group">
          <legend>
            글자 크기 <span className="label-hint">작은 글씨는 4060에게 불편합니다</span>
          </legend>
          <div className="seg-row">
            {FONT_STEPS.map((step) => (
              <button
                key={step.id}
                type="button"
                className={`seg${settings.fontStep === step.id ? ' is-on' : ''}`}
                aria-pressed={settings.fontStep === step.id}
                onClick={() => update('fontStep', step.id as FontStepId)}
              >
                <span className="seg-label">{step.name}</span>
                <span className="seg-hint">{step.hint}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="style-group">
          <legend>테마</legend>
          <div className="theme-grid">
            {THEMES.map((theme) => (
              <button
                key={theme.id}
                type="button"
                className={`theme${settings.theme === theme.id ? ' is-on' : ''}`}
                aria-pressed={settings.theme === theme.id}
                onClick={() => update('theme', theme.id as ThemeId)}
              >
                <span className="theme-dot" style={{ background: theme.bg, borderColor: theme.line }}>
                  {settings.theme === theme.id && <CheckIcon className="theme-check" style={{ color: theme.text }} />}
                </span>
                <span className="theme-name">{theme.name}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="style-group">
          <legend>장 나누기</legend>
          <div className="seg-row seg-row-2">
            <button
              type="button"
              className={`seg${settings.splitMode === 'blank' ? ' is-on' : ''}`}
              aria-pressed={settings.splitMode === 'blank'}
              onClick={() => update('splitMode', 'blank')}
            >
              <span className="seg-label">빈 줄 기준</span>
              <span className="seg-hint">문단마다 한 장</span>
            </button>
            <button
              type="button"
              className={`seg${settings.splitMode === 'line' ? ' is-on' : ''}`}
              aria-pressed={settings.splitMode === 'line'}
              onClick={() => update('splitMode', 'line')}
            >
              <span className="seg-label">줄바꿈 기준</span>
              <span className="seg-hint">한 줄마다 한 장</span>
            </button>
          </div>
        </fieldset>

        <div className="toggles">
          <div className="toggle-row">
            <div>
              <p className="toggle-name" id="page-label">페이지 번호</p>
              <p className="toggle-hint">아래 오른쪽에 1 / 3 표시</p>
            </div>
            <Switch
              id="toggle-page"
              labelledBy="page-label"
              checked={settings.showPage}
              onChange={(next) => update('showPage', next)}
            />
          </div>
          <div className="toggle-row">
            <div>
              <p className="toggle-name" id="source-label">출처 바</p>
              <p className="toggle-hint">작성자·블로그 이름 표시</p>
            </div>
            <Switch
              id="toggle-source"
              labelledBy="source-label"
              checked={settings.showSource}
              onChange={(next) => update('showSource', next)}
            />
          </div>

          <div className="toggle-row toggle-row-stack">
            <div className="toggle-line">
              <div>
                <p className="toggle-name" id="cta-label">마지막 장 저장 유도 문구</p>
                <p className="toggle-hint">저장·팔로우를 부탁하는 한 줄</p>
              </div>
              <Switch id="toggle-cta" labelledBy="cta-label" checked={settings.ctaOn} onChange={(next) => update('ctaOn', next)} />
            </div>
            {settings.ctaOn && (
              <div className="toggle-field">
                <label htmlFor="cta-text">
                  문구 <span className="label-hint">마지막 장 아래에만 들어갑니다</span>
                </label>
                <input
                  id="cta-text"
                  type="text"
                  value={settings.ctaText}
                  maxLength={30}
                  placeholder="도움이 되셨다면 저장·팔로우 해주세요"
                  onChange={(event) => update('ctaText', event.target.value)}
                />
              </div>
            )}
          </div>

          <div className="toggle-row toggle-row-stack">
            <div className="toggle-line">
              <div>
                <p className="toggle-name" id="disclosure-label">대가성·출처 고지</p>
                <p className="toggle-hint">광고·제휴 글에 붙이는 안내</p>
              </div>
              <Switch
                id="toggle-disclosure"
                labelledBy="disclosure-label"
                checked={settings.disclosureOn}
                onChange={(next) => update('disclosureOn', next)}
              />
            </div>
            {settings.disclosureOn && (
              <div className="toggle-field">
                <label htmlFor="disclosure-text">
                  고지 문구 <span className="label-hint">카드 아래 출처 줄 위</span>
                </label>
                <input
                  id="disclosure-text"
                  type="text"
                  value={settings.disclosureText}
                  maxLength={50}
                  placeholder="이 글은 제휴·광고를 포함할 수 있습니다"
                  onChange={(event) => update('disclosureText', event.target.value)}
                />
              </div>
            )}
          </div>

          <div className="toggle-row toggle-row-stack">
            <div>
              <p className="toggle-name">워터마크</p>
              <p className="toggle-hint">무료는 서비스 이름과 프로 안내가 함께 남습니다</p>
            </div>
            <div className="seg-row seg-row-2 seg-inline">
              <button
                type="button"
                className={`seg${settings.watermark === 'free' ? ' is-on' : ''}`}
                aria-pressed={settings.watermark === 'free'}
                onClick={() => update('watermark', 'free')}
              >
                <span className="seg-label">무료</span>
              </button>
              <button
                type="button"
                className={`seg${settings.watermark === 'pro' ? ' is-on' : ''}`}
                aria-pressed={settings.watermark === 'pro'}
                onClick={() => update('watermark', 'pro')}
              >
                <span className="seg-label">프로 체험</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <div className="panel panel-recent">
        <div className="panel-head">
          <h2>최근 작업</h2>
          <span className={`save-state${saveFailed ? ' is-failed' : ''}`} role="status">
            {saveFailed ? '저장할 수 없습니다' : savedLabel ?? '저장 준비 중'}
          </span>
        </div>
        <p className="recent-note">이 브라우저에 자동으로 저장되어, 창을 닫았다 열어도 이어서 고칠 수 있습니다.</p>
        {askReset ? (
          <div className="confirm-row" role="alertdialog" aria-label="처음 상태로 되돌리기">
            <p>작성한 글과 설정을 지우고 첫 샘플로 돌아갑니다.</p>
            <div className="confirm-actions">
              <button type="button" className="btn btn-danger" onClick={onReset}>
                지우고 되돌리기
              </button>
              <button type="button" className="btn" onClick={onCancelReset}>
                취소
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className="btn btn-quiet" onClick={onAskReset}>
            <ResetIcon />
            처음 상태로
          </button>
        )}
      </div>
    </section>
  )
}
