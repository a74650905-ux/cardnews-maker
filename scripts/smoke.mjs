/**
 * 계산 검증 — 텍스트→슬라이드 분할, 비율·글자 크기·테마·대비 계산.
 *
 *   npm run smoke
 *
 * DOM 없이 순수 함수만 검사한다. 줄바꿈 측정은 캔버스 대신 같은 규칙의 근사 측정기를 쓴다.
 */
import { build } from 'esbuild'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const HERE = dirname(fileURLToPath(import.meta.url))
const root = resolve(HERE, '..')
const outFile = resolve(root, '.tmp/deck.mjs')
mkdirSync(resolve(root, '.tmp'), { recursive: true })

await build({
  entryPoints: [resolve(root, 'src/lib/slide.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: outFile,
  logLevel: 'silent',
})

const slide = await import(`${pathToFileURL(outFile).href}?t=${Date.now()}`)
const themeUrl = pathToFileURL(resolve(root, '.tmp/theme.mjs')).href
await build({
  entryPoints: [resolve(root, 'src/lib/theme.ts')],
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: resolve(root, '.tmp/theme.mjs'),
  logLevel: 'silent',
})
const theme = await import(`${themeUrl}?t=${Date.now()}`)

async function loadLib(file, out) {
  const target = resolve(root, '.tmp', out)
  await build({
    entryPoints: [resolve(root, 'src/lib', file)],
    bundle: true,
    format: 'esm',
    platform: 'node',
    outfile: target,
    logLevel: 'silent',
  })
  return import(`${pathToFileURL(target).href}?t=${Date.now()}`)
}

const zipLib = await loadLib('zip.ts', 'zip.mjs')
const intakeLib = await loadLib('intake.ts', 'intake.mjs')
const textEditLib = await loadLib('textEdit.ts', 'textEdit.mjs')

const { splitBody, wrapText, buildDeck, approximateMeasure, pageLabel, downloadName, zipName, ellipsisLine } = slide
const { RATIOS, RATIO_LIST, FONT_STEPS, THEMES, contrastRatio, themeContrast, titlePxFor, footerPxFor, FREE_WATERMARK_HINT, DEFAULT_CTA, DEFAULT_DISCLOSURE } = theme
const { createZip, crc32 } = zipLib
const { readIntake, normalizeBody, hasIntakeText, INTAKE_STORE_PREFIX } = intakeLib
const { insertPageBreak } = textEditLib

let checks = 0
let failed = 0

function check(label, condition, detail = '') {
  checks += 1
  if (condition) {
    console.log(`  ✓ ${label}`)
  } else {
    failed += 1
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`)
  }
}

const measure = (text, px) => approximateMeasure(text, px)
const square = RATIOS.square

function deckOf(overrides = {}) {
  return buildDeck({
    title: '오늘의 건강 꿀팁',
    body: '하루 30분 걷기\n\n물 한 잔\n\n잠들기 전 화면 끄기',
    ratio: square,
    bodyPx: square.body.normal,
    splitMode: 'blank',
    showSource: true,
    showPage: true,
    watermark: 'free',
    ctaOn: true,
    ctaText: DEFAULT_CTA,
    disclosureOn: false,
    disclosureText: DEFAULT_DISCLOSURE,
    measure,
    ...overrides,
  })
}

console.log('\n1. 글 → 장 나누기')
check('빈 줄 기준: 문단 3개 → 3장', splitBody('가\n나\n\n다\n\n라', 'blank').length === 3)
check(
  '빈 줄 기준: 한 줄바꿈은 같은 장',
  splitBody('가\n나\n\n다', 'blank')[0] === '가\n나',
  JSON.stringify(splitBody('가\n나\n\n다', 'blank')),
)
check('줄바꿈 기준: 네 줄 → 4장', splitBody('가\n나\n다\n라', 'line').length === 4)
check('CRLF 정규화', splitBody('가\r\n\r\n나', 'blank').length === 2)
check('빈 문단은 버림', splitBody('\n\n가\n\n\n\n나\n\n', 'blank').length === 2)
check('공백만 있는 줄은 장이 되지 않음', splitBody('  \n\n가', 'blank').length === 1)

console.log('\n2. 줄바꿈 계산')
const wrapped = wrapText('가나다라마바사아자차카타파하', 480, 50, measure)
check('폭을 넘는 단어는 글자 단위로 자름', wrapped.length === 2, JSON.stringify(wrapped))
check(
  '모든 줄이 폭 안에 들어감',
  wrapped.every((line) => approximateMeasure(line, 50) <= 480),
)
const forced = wrapText('첫 줄\n둘째 줄', 2000, 50, measure)
check('\\n 강제 줄바꿈 유지', forced.length === 2 && forced[0] === '첫 줄' && forced[1] === '둘째 줄')
const blankInside = wrapText('가\n\n나', 2000, 50, measure)
check('문단 사이 빈 줄은 한 줄로 유지', blankInside.length === 3 && blankInside[1] === '', JSON.stringify(blankInside))

console.log('\n3. 장 구성')
const deck = deckOf()
check('문단 3개 → 3장', deck.total === 3, String(deck.total))
check('첫 장에만 제목', deck.plans[0].titleOn && deck.plans.slice(1).every((plan) => !plan.titleOn))
check('두 번째 장부터 이어짐 표시 없음', deck.plans.slice(1).every((plan) => plan.continues === false))
check('본문 글자 손실 없음', strip(deckText(deck)) === strip('하루 30분 걷기물 한 잔잠들기 전 화면 끄기'), deckText(deck))
check('빈 본문 + 제목 → 1장', deckOf({ body: '' }).total === 1)
check('빈 본문 + 제목 없음 → 1장(빈 카드)', deckOf({ title: '', body: '' }).total === 1)
check('빈 카드에는 그릴 줄이 없음', deckOf({ title: '', body: '' }).plans[0].bodyLines.length === 0)

const longLine = '가나다라마바사아자차카타파하거너더러머버서어저처커터퍼허'
const longBody = Array.from({ length: 40 }, () => longLine).join('\n')
const splitDeck = deckOf({ title: '긴 글', body: longBody, bodyPx: square.body.xlarge })
check('한 장에 안 들어가는 글은 자동으로 이어짐', splitDeck.total > 1, String(splitDeck.total))
check('이어지는 장 표시', splitDeck.plans.slice(1).some((plan) => plan.continues))
check('모든 장이 조판 한도를 지킴', splitDeck.plans.every((plan) => plan.bodyLines.length <= splitDeck.metrics.maxLinesRest))
check('긴 글도 글자 손실 없음', strip(deckText(splitDeck)) === strip(longBody), `${strip(deckText(splitDeck)).length}/${strip(longBody).length}`)

const lineDeck = deckOf({ body: '가\n나\n다\n라', splitMode: 'line' })
check('줄바꿈 기준이면 네 장', lineDeck.total === 4, String(lineDeck.total))

const cappedDeck = deckOf({
  title: '아주 긴 제목이 들어와도 본문 자리를 모두 먹지 않도록 줄임표로 잘라서 첫 장 위쪽에 앉힙니다 정말로 긴 제목입니다',
  bodyPx: square.body.xlarge,
})
check('너무 긴 제목은 본문 두 줄을 남기고 자름', cappedDeck.titleLines.at(-1).endsWith('…'), cappedDeck.titleLines.at(-1))
check(
  '잘린 제목도 본문 영역을 침범하지 않음',
  cappedDeck.metrics.bodyTopFirst + cappedDeck.metrics.maxLinesFirst * cappedDeck.metrics.lineHeight <=
    cappedDeck.metrics.contentBottom + 1,
)

const twoTitle = deckOf({ title: '아주 긴 제목이 들어오면 두 줄로 나뉘어 첫 장 위쪽을 차지합니다' })
check('긴 제목은 두 줄 이상으로 나뉨', twoTitle.titleLines.length >= 2, String(twoTitle.titleLines.length))
check('제목이 길면 첫 장 본문 줄 수가 줄어듦', twoTitle.metrics.maxLinesFirst < twoTitle.metrics.maxLinesRest)

console.log('\n3-1. 제목 말줄임표·고아 줄')
check(
  '말줄임표 앞 공백 제거',
  ellipsisLine('잘린 제목 줄  ') === '잘린 제목 줄…',
  JSON.stringify(ellipsisLine('잘린 제목 줄  ')),
)
check(
  '잘린 제목 줄 끝은 공백 없이 말줄임표',
  cappedDeck.titleLines.at(-1).endsWith('…') && !/\s…$/.test(cappedDeck.titleLines.at(-1)),
  JSON.stringify(cappedDeck.titleLines.at(-1)),
)

const orphanQuote = wrapText('"이번 주 병원 일정 정리해 줘"처럼', 896, 76, measure)
check(
  '고아 줄 보정: 직전 줄의 끝 어절이 마지막 줄로 내려옴',
  orphanQuote.length === 2 && orphanQuote[1] === '정리해 줘"처럼',
  JSON.stringify(orphanQuote),
)
check(
  '고아 줄 보정 후에도 폭 초과 0건',
  orphanQuote.every((line) => approximateMeasure(line, 76) <= 896),
  orphanQuote.map((line) => Math.round(approximateMeasure(line, 76))).join(' / '),
)
check(
  '고아 줄 보정 후에도 어절 중간 끊김 0건',
  !hasMidWordBreak(orphanQuote, '"이번 주 병원 일정 정리해 줘"처럼'.split(' ')),
  JSON.stringify(orphanQuote),
)

const orphanMed = wrapText('약 봉투를 찍어 "언제 먹는 약인지"', 896, 76, measure)
check(
  '고아 줄 보정: 짧은 마지막 줄이 직전 줄의 끝 어절을 받음',
  orphanMed.length === 2 && orphanMed[1] === '먹는 약인지"',
  JSON.stringify(orphanMed),
)
check(
  '고아 줄 보정 후 마지막 줄이 너무 짧지 않음',
  approximateMeasure(orphanMed.at(-1), 76) >= 896 * 0.4,
  String(Math.round(approximateMeasure(orphanMed.at(-1), 76))),
)

const orphanPortrait = wrapText('하루 30분, 숨이 조금 찰 정도로', 888, 68, measure)
check(
  '세로형에서도 고아 줄 보정',
  orphanPortrait.length === 2 && orphanPortrait[1] === '조금 찰 정도로',
  JSON.stringify(orphanPortrait),
)

check('한 줄짜리 글은 그대로 둠', wrapText('짧은 한 줄', 896, 76, measure).length === 1)
const forcedShort = wrapText('첫 줄\n짧', 896, 76, measure)
check(
  '강제 줄바꿈으로 나뉜 줄은 서로 끌어오지 않음',
  forcedShort.length === 2 && forcedShort[0] === '첫 줄' && forcedShort[1] === '짧',
  JSON.stringify(forcedShort),
)
check(
  '장에 담긴 모든 줄이 본문 폭 안 (보정 후)',
  splitDeck.plans.every((plan) =>
    plan.bodyLines.every(
      (line) => line === '' || approximateMeasure(line, square.body.xlarge) <= square.width - square.margin * 2,
    ),
  ),
)

console.log('\n4. 비율·픽셀')
check('정사각형 1080×1080', RATIOS.square.width === 1080 && RATIOS.square.height === 1080)
check('세로형 1080×1350', RATIOS.portrait.width === 1080 && RATIOS.portrait.height === 1350)
check('가로형 1200×675', RATIOS.wide.width === 1200 && RATIOS.wide.height === 675)
check('비율 3종', RATIO_LIST.length === 3)
for (const ratio of RATIO_LIST) {
  const sizes = FONT_STEPS.map((step) => ratio.body[step.id])
  check(
    `${ratio.name}: 보통 < 크게 < 아주 크게`,
    sizes[0] < sizes[1] && sizes[1] < sizes[2],
    sizes.join(' / '),
  )
  check(`${ratio.name}: 본문 최소 42px (4060 시인성)`, Math.min(...sizes) >= 42, String(Math.min(...sizes)))
  check(`${ratio.name}: 제목이 본문보다 큼`, titlePxFor(sizes[2]) > sizes[2])
  check(`${ratio.name}: 출처 바가 본문보다 작음`, footerPxFor(sizes[0]) < sizes[0])
}

console.log('\n5. 테마·대비')
check('테마 5종', THEMES.length === 5)
check('테마 배경 모두 다름', new Set(THEMES.map((item) => item.bg)).size === 5)
for (const item of THEMES) {
  const ratios = themeContrast(item)
  check(`${item.name}: 본문 대비 ${ratios.body.toFixed(1)}:1 (AAA 7:1)`, ratios.body >= 7)
  check(`${item.name}: 보조 글자 대비 ${ratios.muted.toFixed(1)}:1 (AA 4.5:1)`, ratios.muted >= 4.5)
  check(`${item.name}: 강조색 대비 ${ratios.accent.toFixed(1)}:1 (AA 4.5:1)`, ratios.accent >= 4.5)
  check(`${item.name}: 보라색 아님`, !isPurple(item.bg) && !isPurple(item.accent) && !isPurple(item.text))
}

console.log('\n6. 워터마크·표시')
const freeDeck = deckOf({ watermark: 'free' })
const proDeck = deckOf({ watermark: 'pro' })
check('무료는 워터마크 자리를 비워 둠', freeDeck.metrics.contentBottom < proDeck.metrics.contentBottom)
check('프로 체험은 본문 자리가 넓음', proDeck.metrics.maxLinesRest >= freeDeck.metrics.maxLinesRest)
check('페이지 표기 "1 / 3"', pageLabel(0, 3) === '1 / 3' && pageLabel(2, 3) === '3 / 3')
check('저장 이름 규칙', downloadName(0, 3, square) === 'cardnews-01of03-1080x1080.png')
check('저장 이름 2자리 정렬', downloadName(9, 12, RATIOS.portrait) === 'cardnews-10of12-1080x1350.png')

console.log('\n7. 캔버스 조판 한도')
for (const ratio of RATIO_LIST) {
  for (const step of FONT_STEPS) {
    const metrics = deckOf({ ratio, bodyPx: ratio.body[step.id] }).metrics
    check(
      `${ratio.name}·${step.name}: 본문 영역이 아래 여백을 침범하지 않음`,
      metrics.bodyTopFirst < metrics.contentBottom &&
        metrics.bodyTopFirst + metrics.maxLinesFirst * metrics.lineHeight <= metrics.contentBottom + 1,
    )
    check(`${ratio.name}·${step.name}: 최소 1줄 이상 담김`, metrics.maxLinesFirst >= 1, String(metrics.maxLinesFirst))
  }
}

console.log('\n8. 마지막 장 CTA · 대가성 고지')
const ctaOff = deckOf({ ctaOn: false })
const ctaOn = deckOf({ ctaOn: true })
check('CTA 기본값은 한 줄', ctaOn.ctaLines.length === 1, JSON.stringify(ctaOn.ctaLines))
check('CTA는 마지막 장에만 표시', ctaOn.plans.at(-1).cta === true && ctaOn.plans.slice(0, -1).every((plan) => plan.cta === false))
check('CTA를 끄면 문구 없음', ctaOff.ctaLines.length === 0 && ctaOff.plans.every((plan) => plan.cta === false))
check(
  'CTA 자리만큼 마지막 장 본문 영역만 줄어듦',
  ctaOn.metrics.lastBottom < ctaOn.metrics.contentBottom && ctaOn.metrics.contentBottom === ctaOff.metrics.contentBottom,
  `${ctaOn.metrics.lastBottom} vs ${ctaOn.metrics.contentBottom}`,
)
check(
  'CTA를 켜도 다른 장 본문 기준은 그대로',
  ctaOn.plans[0].bottom === ctaOff.plans[0].bottom && ctaOn.plans[0].bottom === ctaOn.metrics.contentBottom,
)
check('CTA를 켜도 장 수가 늘지 않음', ctaOn.total === ctaOff.total, `${ctaOn.total} vs ${ctaOff.total}`)
check(
  'CTA 문구는 본문 아래·출처 위에 들어감',
  ctaOn.metrics.ctaRuleY > ctaOn.metrics.lastBottom &&
    ctaOn.metrics.ctaTextTop + ctaOn.metrics.ctaLineHeight <= ctaOn.metrics.footerRuleY,
  `${ctaOn.metrics.ctaTextTop}+${ctaOn.metrics.ctaLineHeight} vs ${ctaOn.metrics.footerRuleY}`,
)
const lastPlanOn = ctaOn.plans.at(-1)
const lastTop = lastPlanOn.titleOn ? ctaOn.metrics.bodyTopFirst : ctaOn.metrics.bodyTopRest
const lastStart = lastTop + Math.max(0, (ctaOn.metrics.lastBottom - lastTop - lastPlanOn.bodyLines.length * ctaOn.metrics.lineHeight) / 2)
check(
  '마지막 장 본문이 CTA 자리를 침범하지 않음',
  lastPlanOn.bodyLines.length === 0 ||
    lastStart + lastPlanOn.bodyLines.length * ctaOn.metrics.lineHeight <= ctaOn.metrics.lastBottom + 1,
  String(lastStart),
)
const longCta = deckOf({ ctaText: '아주 긴 마지막 장 문구를 넣으면 한 줄을 넘어가므로 말줄임표로 다듬어야 합니다' })
check('긴 CTA 문구는 한 줄로 다듬음', longCta.ctaLines.length === 1 && longCta.ctaLines[0].endsWith('…'), JSON.stringify(longCta.ctaLines))
check('CTA 말줄임표 앞 공백 없음', !/\s…$/.test(longCta.ctaLines[0]), JSON.stringify(longCta.ctaLines[0]))
check('빈 CTA 문구는 그리지 않음', deckOf({ ctaText: '   ' }).ctaLines.length === 0)

const disclosureOn = deckOf({ disclosureOn: true, disclosureText: DEFAULT_DISCLOSURE })
check('고지 문구는 한 줄', disclosureOn.disclosureLines.length === 1, JSON.stringify(disclosureOn.disclosureLines))
check(
  '고지 문구를 켜면 본문 영역이 한 줄만큼 줄어듦',
  disclosureOn.metrics.contentBottom < ctaOff.metrics.contentBottom,
  `${disclosureOn.metrics.contentBottom} vs ${ctaOff.metrics.contentBottom}`,
)
check(
  '고지 문구는 출처 줄 위에 앉음',
  disclosureOn.metrics.disclosureBaseline < disclosureOn.metrics.footerRuleY &&
    disclosureOn.metrics.contentBottom < disclosureOn.metrics.disclosureBaseline,
)
const longDisclosure = deckOf({ disclosureOn: true, disclosureText: '아주 긴 고지 문구를 넣어도 한 줄을 넘지 않도록 말줄임표로 다듬어서 카드 아래에 조용히 남깁니다 제휴 링크와 광고가 포함되어 있습니다' })
check(
  '긴 고지 문구도 한 줄로 다듬음',
  longDisclosure.disclosureLines.length === 1 && longDisclosure.disclosureLines[0].endsWith('…'),
  JSON.stringify(longDisclosure.disclosureLines),
)
check('고지를 끄면 고지 줄 없음', ctaOff.disclosureLines.length === 0)
check('무료 워터마크에 프로 안내 포함', FREE_WATERMARK_HINT.includes('프로'), FREE_WATERMARK_HINT)

console.log('\n9. 장 나누기 버튼 계산')
const breakEnd = insertPageBreak('가나', 2, 2)
check('맨 끝에서 누르면 빈 줄 두 개가 붙음', breakEnd.text === '가나\n\n' && breakEnd.caret === 4, JSON.stringify(breakEnd))
const breakMid = insertPageBreak('가나다라', 2, 2)
check('커서 자리에 빈 줄을 넣음', breakMid.text === '가나\n\n다라', JSON.stringify(breakMid))
check('커서는 새 문단 맨 앞으로', breakMid.caret === 4, String(breakMid.caret))
const breakSelection = insertPageBreak('가나다라', 1, 3)
check('선택 영역을 빈 줄로 바꿈', breakSelection.text === '가\n\n라', JSON.stringify(breakSelection))
const breakTwice = insertPageBreak('가\n\n나', 1, 1)
check('이미 나뉜 자리에서 또 눌러도 빈 줄이 쌓이지 않음', breakTwice.text === '가\n\n나', JSON.stringify(breakTwice))
const breakSpace = insertPageBreak('가나   ', 5, 5)
check('커서 앞 끝 공백은 털어냄', breakSpace.text === '가나\n\n', JSON.stringify(breakSpace))
check('빈 본문에서는 아무것도 넣지 않음', insertPageBreak('', 0, 0).text === '' && insertPageBreak('', 0, 0).caret === 0)
const breakDeck = deckOf({ body: '가나\n\n다라' })
check('빈 줄로 나뉜 글은 두 장', breakDeck.total === 2, String(breakDeck.total))

console.log('\n10. ZIP 묶음 저장')
check('CRC32 표준 검증값', crc32(new TextEncoder().encode('123456789')) === 0xcbf43926, String(crc32(new TextEncoder().encode('123456789'))))
check('빈 파일 CRC32 = 0', crc32(new Uint8Array(0)) === 0)
const pngA = new TextEncoder().encode('fake-png-a')
const pngB = new Uint8Array([0, 1, 2, 3, 255])
const zipBytes = createZip(
  [
    { name: 'cardnews-01of02-1080x1080.png', data: pngA },
    { name: 'cardnews-02of02-1080x1080.png', data: pngB },
  ],
  new Date(2026, 11, 6, 3, 0, 0),
)
const unpacked = unzipStore(zipBytes)
check('ZIP 시그니처', String.fromCharCode(...zipBytes.slice(0, 4)) === 'PK\u0003\u0004', String.fromCharCode(...zipBytes.slice(0, 4)))
check('ZIP 항목 2개', unpacked.entries.length === 2, String(unpacked.entries.length))
check('모든 항목 store(무압축)', unpacked.entries.every((entry) => entry.method === 0))
check('파일 이름 UTF-8 플래그', unpacked.entries.every((entry) => (entry.flags & 0x0800) !== 0))
check('파일 이름 보존', unpacked.entries[0].name === 'cardnews-01of02-1080x1080.png', unpacked.entries[0].name)
check('첫 파일 내용 일치', Buffer.compare(Buffer.from(unpacked.entries[0].data), Buffer.from(pngA)) === 0)
check('둘째 파일 내용 일치', Buffer.compare(Buffer.from(unpacked.entries[1].data), Buffer.from(pngB)) === 0)
check('항목별 CRC 기록', unpacked.entries.every((entry) => entry.crc === crc32(entry.data)))
check('중앙 디렉터리 항목 수', unpacked.count === 2, String(unpacked.count))
check('중앙 디렉터리 위치 기록', unpacked.centralOffset > 0 && unpacked.centralOffset < zipBytes.length)
check('EOCD 가 파일 끝', unpacked.eocdAt === zipBytes.length - 22, String(unpacked.eocdAt))
check('ZIP 이름 규칙', zipName(3, square) === 'cardnews-03slides-1080x1080.zip', zipName(3, square))
check('ZIP 이름 두 자리 정렬', zipName(12, RATIOS.wide) === 'cardnews-12slides-1200x675.zip', zipName(12, RATIOS.wide))

console.log('\n11. 말결 연동 수신')
const intakeQuery = readIntake('?title=병원%20일정&body=첫째%20문단%0A%0A둘째%20문단', '')
check('쿼리에서 제목을 받음', intakeQuery?.title === '병원 일정', JSON.stringify(intakeQuery))
check('쿼리에서 빈 줄 포함 본문을 받음', intakeQuery?.body === '첫째 문단\n\n둘째 문단', JSON.stringify(intakeQuery?.body))
const intakeHash = readIntake('', '#title=해시로%20온%20글&source=@내아이디')
check('해시에서도 받음', intakeHash?.title === '해시로 온 글' && intakeHash?.source === '@내아이디')
check('쿼리가 해시보다 우선', readIntake('?title=쿼리', '#title=해시')?.title === '쿼리')
check('본문의 %5Cn 글자도 줄바꿈으로', normalizeBody('가\\n나') === '가\n나', JSON.stringify(normalizeBody('가\\n나')))
check('없는 비율은 무시', readIntake('?ratio=banana', '')?.ratio === undefined)
check('테마는 검증 후 적용', readIntake('?theme=navy', '')?.theme === 'navy')
check('모르는 키만 있으면 null', readIntake('?foo=bar', '') === null)
check('빈 주소는 null', readIntake('', '') === null)
check('글이 있으면 수신 글 있음', hasIntakeText(intakeQuery) && !hasIntakeText(readIntake('?theme=navy', '')))
check('받은 글로 카드가 만들어짐', deckOf({ title: intakeQuery.title, body: intakeQuery.body }).total === 2)

console.log('\n12. 긴 글 열쇠 수신 (P3)')
const fakeStore = new Map()
globalThis.window = {
  localStorage: {
    getItem: (key) => fakeStore.get(key) ?? null,
    setItem: (key, value) => fakeStore.set(key, value),
    removeItem: (key) => fakeStore.delete(key),
  },
}
const token = 'abcd1234'
const storedBody = Array.from({ length: 60 }, (_, index) => `${index + 1}번째 아주 긴 카드 본문입니다`).join('\n')
fakeStore.set(`${INTAKE_STORE_PREFIX}${token}`, JSON.stringify({ title: '저장된 제목', body: storedBody }))
const fromStore = readIntake(`?i=${token}`, '')
check('열쇠만 있으면 저장소에서 글을 찾음', fromStore?.body === storedBody && fromStore?.title === '저장된 제목', JSON.stringify(fromStore?.title))
check('한 번 읽은 사본은 지움', !fakeStore.has(`${INTAKE_STORE_PREFIX}${token}`))
fakeStore.set(`${INTAKE_STORE_PREFIX}${token}`, JSON.stringify({ title: '저장된 제목', body: storedBody }))
const shortBody = readIntake(`?i=${token}&body=짧은%20본문`, '')
check('주소 본문이 너무 짧으면 저장소 본문으로', shortBody?.body === storedBody, String(shortBody?.body?.length))
check('주소에 제목이 있으면 주소 제목 우선', shortBody?.title === '저장된 제목', String(shortBody?.title))
fakeStore.set(`${INTAKE_STORE_PREFIX}${token}`, JSON.stringify({ title: '저장된 제목', body: storedBody }))
const fullUrlBody = `${'긴 본문입니다. '.repeat(20)}끝`
const urlFirst = readIntake(`?i=${token}&title=주소 제목&body=${encodeURIComponent(fullUrlBody)}`, '')
check('주소에 충분한 본문이 있으면 주소 본문 우선', urlFirst?.body === fullUrlBody, String(urlFirst?.body?.length))
check('쓰지 않은 사본도 지움', !fakeStore.has(`${INTAKE_STORE_PREFIX}${token}`))
check('열쇠 모양이 이상하면 무시', readIntake('?i=..%2F..%2Fetc', '') === null)
check('열쇠만 있고 사본이 없으면 null', readIntake('?i=nothing99', '') === null)
check('열쇠는 수신 글 값에 섞이지 않음', readIntake(`?i=${token}&theme=navy`, '')?.theme === 'navy')
delete globalThis.window

console.log(`\n결과: ${checks - failed}/${checks} 통과`)
if (failed) process.exit(1)

/* ── 도우미 ─────────────────────────────────────────────── */

function strip(text) {
  return text.replace(/\s/g, '')
}

/** 어절 가운데가 잘렸는지: 인접한 두 줄의 끝·앞 조각이 원래 한 어절이면 끊긴 것이다. */
function hasMidWordBreak(lines, tokens) {
  for (let index = 0; index < lines.length - 1; index += 1) {
    const tail = lines[index].split(' ').filter(Boolean).at(-1)
    const head = lines[index + 1].split(' ').filter(Boolean)[0]
    if (tail && head && tokens.includes(`${tail}${head}`)) return true
  }
  return false
}

function deckText(value) {
  return value.plans.map((plan) => plan.bodyLines.join('')).join('')
}

/** store 방식 ZIP을 다시 풀어 검사한다. (검증용 최소 구현) */
function unzipStore(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const decoder = new TextDecoder()
  const entries = []
  let offset = 0
  while (view.getUint32(offset, true) === 0x04034b50) {
    const flags = view.getUint16(offset + 6, true)
    const method = view.getUint16(offset + 8, true)
    const crc = view.getUint32(offset + 14, true)
    const size = view.getUint32(offset + 18, true)
    const nameLen = view.getUint16(offset + 26, true)
    const extraLen = view.getUint16(offset + 28, true)
    const name = decoder.decode(bytes.subarray(offset + 30, offset + 30 + nameLen))
    const start = offset + 30 + nameLen + extraLen
    entries.push({ name, flags, method, crc, data: bytes.subarray(start, start + size) })
    offset = start + size
  }
  const eocdAt = bytes.length - 22
  const count = view.getUint16(eocdAt + 10, true)
  const centralOffset = view.getUint32(eocdAt + 16, true)
  return { entries, count, centralOffset, eocdAt }
}

function isPurple(hex) {
  const clean = hex.replace('#', '')
  const r = parseInt(clean.slice(0, 2), 16) / 255
  const g = parseInt(clean.slice(2, 4), 16) / 255
  const b = parseInt(clean.slice(4, 6), 16) / 255
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  const delta = max - min
  const lightness = (max + min) / 2
  if (delta === 0) return false
  const saturation = delta / (1 - Math.abs(2 * lightness - 1))
  let hue = 0
  if (max === r) hue = 60 * (((g - b) / delta) % 6)
  else if (max === g) hue = 60 * ((b - r) / delta + 2)
  else hue = 60 * ((r - g) / delta + 4)
  if (hue < 0) hue += 360
  return saturation > 0.25 && hue >= 255 && hue <= 320
}
