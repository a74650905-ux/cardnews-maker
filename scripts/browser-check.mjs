/**
 * 브라우저 검증 — 빌드 결과(dist/)를 실제 Chromium 으로 열어
 * 샘플·입력·장 전환·비율·테마·글자 크기·토글·PNG 저장·반응형을 확인한다.
 *
 *   npm run build && npm run verify:browser
 *
 * 정적 서버는 4176 포트를 쓴다(다른 앱 검증과 충돌을 피하려고).
 * 스크린샷: downloads/cardnews_maker_desktop.png, downloads/cardnews_maker_mobile.png
 * 노트북 첫 화면: downloads/cardnews_maker_v3_1366x768.png, downloads/cardnews_maker_v3_1280x800.png
 * v3.1: 이미 열린 탭의 해시 수신, 긴 글 열쇠(`i`) 수신, 모바일 미리보기 바로가기,
 *       downloads/cardnews_maker_mobile_jump.png
 * 저장 PNG: downloads/cardnews_png_square.png, cardnews_png_portrait.png, cardnews_png_wide.png
 *           downloads/cardnews_slides/*.png, downloads/cardnews_slides_zip.zip
 */
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { createHash } from 'node:crypto'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { readFile, stat } from 'node:fs/promises'
import { extname, join, resolve, dirname } from 'node:path'
import { fileURLToPath } from 'node:url'

const require = createRequire(import.meta.url)
const { chromium } = require('/workspace/.tools/pw/node_modules/playwright')

const HERE = dirname(fileURLToPath(import.meta.url))
const root = resolve(HERE, '..')
const workspace = resolve(root, '../..')
const downloads = resolve(workspace, 'downloads')
const slidesDir = resolve(downloads, 'cardnews_slides')
mkdirSync(downloads, { recursive: true })
mkdirSync(slidesDir, { recursive: true })

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
}

const PORT = Number(process.env.PORT ?? 4176)
const dist = resolve(root, 'dist')
let server = null
let BASE = process.env.BASE_URL ?? ''

async function startServer() {
  if (BASE) return
  server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://127.0.0.1')
      let path = join(dist, decodeURIComponent(url.pathname))
      if (!path.startsWith(dist)) path = join(dist, 'index.html')
      const info = await stat(path).catch(() => null)
      if (!info || info.isDirectory()) path = join(dist, 'index.html')
      const body = await readFile(path)
      res.writeHead(200, { 'content-type': MIME[extname(path)] ?? 'application/octet-stream' })
      res.end(body)
    } catch {
      res.writeHead(404).end('not found')
    }
  })
  await new Promise((ok, fail) => {
    server.once('error', fail)
    server.listen(PORT, '127.0.0.1', ok)
  })
  BASE = `http://127.0.0.1:${PORT}/`
}

const problems = []
let checks = 0
let failed = 0

function check(label, condition, detail = '') {
  checks += 1
  if (condition) console.log(`  ✓ ${label}`)
  else {
    failed += 1
    console.error(`  ✗ ${label}${detail ? ` — ${detail}` : ''}`)
  }
}

const LD_LIBRARY_PATH =
  '/workspace/.cache/chromium-libs/usr/lib/x86_64-linux-gnu:/workspace/.cache/chromium-libs/lib/x86_64-linux-gnu'

function watch(page, tag) {
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push({ tag, type: 'console', text: message.text() })
  })
  page.on('pageerror', (error) => problems.push({ tag, type: 'pageerror', text: error.message }))
  page.on('requestfailed', (request) => {
    const url = request.url()
    if (url.startsWith(BASE) || url.startsWith('data:')) {
      problems.push({ tag, type: 'requestfailed', text: `${url} ${request.failure()?.errorText}` })
    }
  })
}

/* ── 정적 검사 ────────────────────────────────────────── */
console.log('\n정적 검사')
const css = readFileSync(resolve(root, 'src/index.css'), 'utf8')
const sourceFiles = [
  'App.tsx',
  'main.tsx',
  'components/EditorPanel.tsx',
  'components/PreviewPanel.tsx',
  'components/Icons.tsx',
  'lib/slide.ts',
  'lib/render.ts',
  'lib/theme.ts',
  'lib/samples.ts',
  'lib/storage.ts',
  'lib/download.ts',
  'lib/measure.ts',
  'lib/zip.ts',
  'lib/intake.ts',
  'lib/textEdit.ts',
].map((file) => readFileSync(resolve(root, 'src', file), 'utf8'))
const allSource = `${css}\n${sourceFiles.join('\n')}`

check('그라디언트 0건', !/gradient/i.test(css))
const purple = ['#7c3aed', '#8b5cf6', '#a855f7', '#9333ea', '#6366f1', '#818cf8', '#c4b5fd', '#e9d5ff', '#f3e8ff', '#ede9fe', '#6b3fa0']
check('보라 계열 색상 0건', !purple.some((token) => allSource.toLowerCase().includes(token)))
check('이모지 아이콘 0건', !/[\u{1F000}-\u{1FAFF}\u{2700}-\u{27BF}]/u.test(allSource.replace(/✓/g, '')))
const proxyMarker = new RegExp(['youth', 'startup', 'proxy'].join('-'))
check('어머님 계정 문자열 0건', !/a7\d{7}/.test(allSource) && !proxyMarker.test(allSource))
check('외부 프록시·API 주소 0건', !/https:\/\/[a-z0-9-]+\.workers\.dev/.test(allSource) && !/fetch\(/.test(allSource))
check('ZIP 외부 라이브러리 0건', !/jszip|fflate|zip\.js/i.test(allSource))
check('영문 eyebrow·kicker 없음', !/eyebrow|kicker|overline/i.test(allSource))
check('본문 16px', /font-size:\s*16px/.test(css))
check('본문 줄 높이 1.6', /line-height:\s*1\.6/.test(css))
check('줄 길이 65ch 상한 토큰', css.includes('--measure: 65ch'))
check('눌림 scale(0.96)', /scale\(0\.96\)/.test(css))
check('모션 120/220/420ms', /--t1:\s*120ms/.test(css) && /--t2:\s*220ms/.test(css) && /--t3:\s*420ms/.test(css))
check('이징 cubic-bezier(0.23, 1, 0.32, 1)', css.includes('cubic-bezier(0.23, 1, 0.32, 1)'))
check('reduced-motion 대응', css.includes('prefers-reduced-motion'))
check('터치 44px 규칙', /44px/.test(css))
check('카드 속 카드 방지 규칙 없음', !/\.panel\s+\.panel/.test(css))

await startServer()
console.log(`\n열기: ${BASE}`)

const browser = await chromium.launch({
  executablePath: '/workspace/.cache/ms-playwright/chromium-1148/chrome-linux/chrome',
  args: ['--no-sandbox', '--disable-dev-shm-usage'],
  env: { ...process.env, LD_LIBRARY_PATH },
})

const externalRequests = []
const desktopCtx = await browser.newContext({
  viewport: { width: 1280, height: 900 },
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
  acceptDownloads: true,
})
const page = await desktopCtx.newPage()
watch(page, 'desktop')
page.on('request', (request) => {
  const url = request.url()
  if (!url.startsWith(BASE) && !url.startsWith('data:') && !url.startsWith('blob:')) externalRequests.push(url)
})
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForSelector('canvas.preview-canvas')
await page.waitForFunction(() => document.fonts.check('16px Pretendard'))

console.log('\n첫 화면 (1280×900)')
check('제목', (await page.title()).includes('큰글씨 카드뉴스'))
check('h1 이 제품을 말한다', (await page.locator('h1').innerText()) === '큰글씨 카드뉴스')
check('샘플 3종', (await page.locator('.sample').count()) === 3)
check('기본 샘플 본문', (await page.locator('#body').inputValue()).includes('말로 물어보면 됩니다'))
check('기본 제목', (await page.locator('#title').inputValue()) === '4060을 위한 AI 비서 활용법')
check('기본 출처', (await page.locator('#source').inputValue()) === '@지식줍줍')
check('저장 버튼 위 샘플 출처 안내', (await page.locator('.flash.is-warn').innerText()).includes('내 아이디'))
check('기본 3장', (await page.locator('canvas.preview-canvas').getAttribute('data-total')) === '3')
check('정사각형 1080', (await page.locator('canvas.preview-canvas').getAttribute('data-width')) === '1080')
check('아주 크게 76px', (await page.locator('canvas.preview-canvas').getAttribute('data-font-px')) === '76')
check('크림 테마', (await page.locator('canvas.preview-canvas').getAttribute('data-theme')) === '따뜻한 크림')
check('미리보기 크기 표시', (await page.locator('.preview-size').innerText()) === '1080 × 1080')
check('대비 표시', (await page.locator('.preview-meta').innerText()).includes('14.0:1'))
check('저장 버튼 3개', (await page.locator('.actions .btn').count()) === 3)
check('ZIP 저장 버튼 있음', (await page.getByRole('button', { name: '전체 3장 ZIP 저장' }).count()) === 1)
check('CTA 기본 켜짐', (await page.locator('canvas.preview-canvas').getAttribute('data-cta')) === 'true')
check('고지 기본 꺼짐', (await page.locator('canvas.preview-canvas').getAttribute('data-disclosure')) === 'false')
check('자동 저장 상태', /자동 저장/.test(await page.locator('.save-state').innerText()))
check('가로 스크롤 없음', !(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)))
check('외부 요청 0건', externalRequests.length === 0, externalRequests.slice(0, 3).join(' '))

console.log('\n캔버스 실제 렌더링')
const bgPixel = await canvasPixel(page, 8, 8)
check('크림 배경 픽셀', bgPixel.slice(0, 3).join(',') === '246,239,223', bgPixel.join(','))
const colorCount = await page.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  const ctx = canvas.getContext('2d')
  const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
  const set = new Set()
  for (let y = 0; y < canvas.height; y += 6) {
    for (let x = 0; x < canvas.width; x += 6) {
      const i = (y * canvas.width + x) * 4
      set.add(`${data[i]},${data[i + 1]},${data[i + 2]}`)
    }
  }
  return set.size
})
check('글자·강조색이 실제로 그려짐 (색 3종 이상)', colorCount >= 3, String(colorCount))
check('캔버스 내부 해상도 1080×1080', await page.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  return canvas.width === 1080 && canvas.height === 1080
}))
check('표시 크기는 화면에 맞게 축소', await page.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  return canvas.getBoundingClientRect().width < 1080
}))
check('Pretendard 로드', await page.evaluate(() => document.fonts.check('700 76px Pretendard')))

console.log('\n장 넘기기')
const initialSig = await canvasSignature(page)
check('1 / 3 표시', (await page.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '1 / 3')
check('첫 장에서 이전 버튼 비활성', await page.getByRole('button', { name: '이전 장' }).isDisabled())
await page.getByRole('button', { name: '다음 장' }).click()
await page.waitForTimeout(150)
check('다음 장 2 / 3', (await page.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '2 / 3')
check('캔버스 data-slide 갱신', (await page.locator('canvas.preview-canvas').getAttribute('data-slide')) === '2')
const secondSig = await canvasSignature(page)
check('장이 바뀌면 그림도 바뀜', initialSig !== secondSig)
await page.getByRole('button', { name: '3장 보기' }).click()
await page.waitForTimeout(150)
check('점 버튼으로 3장', (await page.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '3 / 3')
check('마지막 장에서 다음 버튼 비활성', await page.getByRole('button', { name: '다음 장' }).isDisabled())
await page.keyboard.press('ArrowLeft')
await page.waitForTimeout(150)
check('왼쪽 방향키로 이전 장', (await page.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '2 / 3')
await page.locator('.panel-write').click({ position: { x: 4, y: 4 } })
await page.keyboard.press('ArrowRight')
await page.waitForTimeout(150)
check('오른쪽 방향키로 다음 장', (await page.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '3 / 3')
await page.getByRole('button', { name: '1장 보기' }).click()

console.log('\n현재 장 PNG 저장 (미리보기와 픽셀 일치)')
const currentDownload = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: '현재 장 PNG' }).click(),
])
const squarePath = resolve(downloads, 'cardnews_png_square.png')
await currentDownload[0].saveAs(squarePath)
check('파일 이름 규칙', currentDownload[0].suggestedFilename() === 'cardnews-01of03-1080x1080.png', currentDownload[0].suggestedFilename())
const squareInfo = pngSize(squarePath)
check('PNG 시그니처', squareInfo.png)
check('PNG 실제 해상도 1080×1080', squareInfo.width === 1080 && squareInfo.height === 1080, `${squareInfo.width}×${squareInfo.height}`)
const pixelMatch = await comparePngToCanvas(page, squarePath, [
  [10, 10],
  [540, 120],
  [540, 540],
  [140, 940],
  [1040, 940],
])
check('내려받은 PNG 가 미리보기와 같은 픽셀', pixelMatch.same, `${pixelMatch.checked}개 지점`)
check('PNG 가 충분한 크기(빈 파일 아님)', squareInfo.bytes > 20000, String(squareInfo.bytes))
await page.waitForTimeout(200)
check('저장 안내 문구', (await page.locator('.flash').innerText()).includes('저장했어요'))

console.log('\n비율 바꾸기')
await page.getByRole('button', { name: /세로형 4:5/ }).click()
await page.waitForTimeout(250)
check('세로형 캔버스 1080×1350', await page.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  return canvas.width === 1080 && canvas.height === 1350
}))
check('세로형 크기 표시', (await page.locator('.preview-size').innerText()) === '1080 × 1350')
const portraitDownload = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: '현재 장 PNG' }).click(),
])
const portraitPath = resolve(downloads, 'cardnews_png_portrait.png')
await portraitDownload[0].saveAs(portraitPath)
const portraitInfo = pngSize(portraitPath)
check('세로형 PNG 1080×1350', portraitInfo.width === 1080 && portraitInfo.height === 1350, `${portraitInfo.width}×${portraitInfo.height}`)
check('세로형 파일 이름', portraitDownload[0].suggestedFilename().includes('1080x1350'), portraitDownload[0].suggestedFilename())
const portraitMatch = await comparePngToCanvas(page, portraitPath, [
  [10, 10],
  [540, 200],
  [540, 675],
  [1040, 1320],
])
check('세로형 PNG 가 미리보기와 같은 픽셀', portraitMatch.same, `${portraitMatch.checked}개 지점`)

await page.getByRole('button', { name: /가로형 16:9/ }).click()
await page.waitForTimeout(250)
check('가로형 캔버스 1200×675', await page.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  return canvas.width === 1200 && canvas.height === 675
}))
const wideDownload = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: '현재 장 PNG' }).click(),
])
const widePath = resolve(downloads, 'cardnews_png_wide.png')
await wideDownload[0].saveAs(widePath)
const wideInfo = pngSize(widePath)
check('가로형 PNG 1200×675', wideInfo.width === 1200 && wideInfo.height === 675, `${wideInfo.width}×${wideInfo.height}`)

console.log('\n테마·글자 크기')
await page.getByRole('button', { name: /정사각형 1:1/ }).click()
await page.getByRole('button', { name: /딥 네이비/ }).click()
await page.waitForTimeout(250)
check('테마 data 갱신', (await page.locator('canvas.preview-canvas').getAttribute('data-theme')) === '딥 네이비')
const navyPixel = await canvasPixel(page, 8, 8)
check('네이비 배경 픽셀', navyPixel.slice(0, 3).join(',') === '22,36,59', navyPixel.join(','))
check('테마 대비 문구 갱신', (await page.locator('.preview-meta').innerText()).includes('13.5:1'))
await page.getByRole('button', { name: /보통/ }).click()
await page.waitForTimeout(250)
check('보통 54px', (await page.locator('canvas.preview-canvas').getAttribute('data-font-px')) === '54')
check('글자 크기 문구 갱신', (await page.locator('.preview-meta').innerText()).includes('본문 54px'))
await page.getByRole('button', { name: /^크게/ }).click()
await page.waitForTimeout(250)
check('크게 64px', (await page.locator('canvas.preview-canvas').getAttribute('data-font-px')) === '64')

console.log('\n표시 토글 (캔버스가 실제로 바뀌는지)')
const beforePageToggle = await canvasSignature(page)
await page.locator('#toggle-page').click()
await page.waitForTimeout(250)
check('페이지 번호 끔', (await page.locator('canvas.preview-canvas').getAttribute('data-show-page')) === 'false')
check('페이지 번호 끄면 그림 바뀜', (await canvasSignature(page)) !== beforePageToggle)
await page.locator('#toggle-page').click()
await page.waitForTimeout(250)
check('페이지 번호 다시 켬', (await page.locator('canvas.preview-canvas').getAttribute('data-show-page')) === 'true')

const beforeSourceToggle = await canvasSignature(page)
await page.locator('#toggle-source').click()
await page.waitForTimeout(250)
check('출처 바 끔', (await page.locator('canvas.preview-canvas').getAttribute('data-show-source')) === 'false')
check('출처 바 끄면 그림 바뀜', (await canvasSignature(page)) !== beforeSourceToggle)
await page.locator('#toggle-source').click()

const beforeWatermark = await canvasSignature(page)
await page.locator('.seg-inline').getByRole('button', { name: '프로 체험' }).click()
await page.waitForTimeout(250)
check('프로 체험 워터마크 없음', (await page.locator('canvas.preview-canvas').getAttribute('data-watermark')) === 'pro')
check('워터마크를 끄면 그림 바뀜', (await canvasSignature(page)) !== beforeWatermark)
await page.locator('.seg-inline').getByRole('button', { name: '무료' }).click()

console.log('\n마지막 장 CTA · 대가성 고지')
await page.getByRole('button', { name: '3장 보기' }).click()
await page.waitForTimeout(200)
const lastWithCta = await canvasSignature(page)
await page.locator('#toggle-cta').click()
await page.waitForTimeout(250)
check('CTA 끔', (await page.locator('canvas.preview-canvas').getAttribute('data-cta')) === 'false')
const lastWithoutCta = await canvasSignature(page)
check('CTA를 끄면 마지막 장 그림이 바뀜', lastWithCta !== lastWithoutCta)
await page.locator('#toggle-cta').click()
await page.waitForTimeout(250)
check('CTA 다시 켬', (await page.locator('canvas.preview-canvas').getAttribute('data-cta')) === 'true')

await page.getByRole('button', { name: '1장 보기' }).click()
await page.waitForTimeout(200)
const firstWithCta = await canvasSignature(page)
await page.locator('#toggle-cta').click()
await page.waitForTimeout(250)
const firstCtaOff = await canvasSignature(page)
await page.locator('#toggle-cta').click()
await page.waitForTimeout(250)
const firstCtaOn = await canvasSignature(page)
check(
  'CTA를 켜고 꺼도 첫 장은 그대로 (본문이 흔들리지 않음)',
  firstWithCta === firstCtaOff && firstCtaOff === firstCtaOn,
  `${firstWithCta}/${firstCtaOff}/${firstCtaOn}`,
)

await page.getByRole('button', { name: '3장 보기' }).click()
await page.waitForTimeout(200)
const beforeCtaText = await canvasSignature(page)
check('CTA 문구 입력칸 보임', (await page.locator('#cta-text').count()) === 1)
await page.locator('#cta-text').fill('오늘 글이 도움이 되셨다면 저장해 주세요')
await page.waitForTimeout(300)
check('CTA 문구를 고치면 그림이 바뀜', (await canvasSignature(page)) !== beforeCtaText)
check('CTA 문구 기본값 유지 확인', (await page.locator('#cta-text').inputValue()).startsWith('오늘 글이'))

const beforeDisclosure = await canvasSignature(page)
await page.locator('#toggle-disclosure').click()
await page.waitForTimeout(250)
check('고지 문구 켬', (await page.locator('canvas.preview-canvas').getAttribute('data-disclosure')) === 'true')
check('고지 문구를 켜면 그림이 바뀜', (await canvasSignature(page)) !== beforeDisclosure)
check('고지 문구 입력칸 보임', (await page.locator('#disclosure-text').count()) === 1)
await page.locator('#disclosure-text').fill('제휴 링크가 포함된 글입니다')
await page.waitForTimeout(300)
check('고지 문구를 고치면 그림이 바뀜', (await canvasSignature(page)) !== beforeDisclosure)
await page.locator('#toggle-disclosure').click()
await page.waitForTimeout(250)
check('고지 문구 끔', (await page.locator('canvas.preview-canvas').getAttribute('data-disclosure')) === 'false')
check('고지를 끄면 입력칸도 사라짐', (await page.locator('#disclosure-text').count()) === 0)

console.log('\n글 입력·장 나누기')
const textarea = page.locator('#body')
await textarea.fill('첫 번째 문단입니다.\n\n두 번째 문단입니다.')
await page.waitForTimeout(300)
check('빈 줄 1개 → 2장', (await page.locator('canvas.preview-canvas').getAttribute('data-total')) === '2')
check('글자 수 표시', /^\d+자 · 2장$/.test((await page.locator('.panel-note').first().innerText()).trim()), await page.locator('.panel-note').first().innerText())

const breakBtn = page.getByRole('button', { name: '장 나누기' })
const breakBox = await breakBtn.boundingBox()
const bodyBox = await textarea.boundingBox()
check('장 나누기 버튼이 본문 입력칸 위에 있음', !!breakBox && !!bodyBox && breakBox.y + breakBox.height <= bodyBox.y + 1, `${breakBox?.y}+${breakBox?.height} vs ${bodyBox?.y}`)
await textarea.fill('한 문단만 있는 글')
await textarea.click()
await textarea.press('End')
await breakBtn.click()
await page.waitForTimeout(250)
check('장 나누기: 빈 줄 두 개가 들어감', (await textarea.inputValue()) === '한 문단만 있는 글\n\n', JSON.stringify(await textarea.inputValue()))
check('장 나누기 뒤에도 본문에 포커스', await page.evaluate(() => document.activeElement?.id === 'body'))
check('커서가 새 문단 맨 앞', await page.evaluate(() => {
  const field = document.getElementById('body')
  return field.selectionStart === field.value.length && field.selectionEnd === field.value.length
}))
await page.keyboard.type('두 번째 문단')
await page.waitForTimeout(350)
check('이어서 쓰면 새 장이 됨', (await page.locator('canvas.preview-canvas').getAttribute('data-total')) === '2')
check('장 나누기 안내 문구', (await page.locator('.break-hint').innerText()).includes('새 장'))
await breakBtn.click()
await page.waitForTimeout(200)
check('두 번 눌러도 빈 줄이 쌓이지 않음', !(await textarea.inputValue()).includes('\n\n\n'))

await textarea.fill('한 줄\n두 줄\n세 줄\n네 줄')
await page.getByRole('button', { name: /줄바꿈 기준/ }).click()
await page.waitForTimeout(300)
check('줄바꿈 기준 → 4장', (await page.locator('canvas.preview-canvas').getAttribute('data-total')) === '4')
await page.getByRole('button', { name: /빈 줄 기준/ }).click()
await textarea.fill(Array.from({ length: 30 }, () => '아주 긴 문장을 여러 줄 넣어 자동 분할을 확인합니다').join('\n'))
await page.waitForTimeout(300)
const autoTotal = Number(await page.locator('canvas.preview-canvas').getAttribute('data-total'))
check('긴 글은 자동으로 여러 장', autoTotal > 1, String(autoTotal))
check('자동 분할된 장 수만큼 점 표시', (await page.locator('.dot').count()) === autoTotal)

console.log('\n샘플·빈 카드')
await page.getByRole('button', { name: /오늘의 건강 꿀팁/ }).click()
await page.waitForTimeout(300)
check('건강 샘플 본문', (await page.locator('#body').inputValue()).includes('하루 30분'))
check('건강 샘플 세로형', (await page.locator('canvas.preview-canvas').getAttribute('data-width')) === '1080' && (await page.locator('canvas.preview-canvas').getAttribute('data-height')) === '1350')
check('건강 샘플 포레스트', (await page.locator('canvas.preview-canvas').getAttribute('data-theme')) === '포레스트 그린')
check('샘플 선택 표시', (await page.getByRole('button', { name: /오늘의 건강 꿀팁/ }).getAttribute('aria-pressed')) === 'true')
check('샘플 출처 경고 보임', (await page.locator('.source-warn').count()) === 1)
check('샘플 출처 경고 문구', (await page.locator('.source-warn').innerText()).includes('내 블로그·인스타 아이디'))
await page.getByRole('button', { name: '내 아이디로 바꾸기' }).click()
check('내 아이디로 바꾸기 → 출처 칸에 포커스', await page.evaluate(() => document.activeElement?.id === 'source'))
await page.locator('#source').fill('@내블로그')
await page.waitForTimeout(250)
check('내 아이디를 넣으면 경고가 사라짐', (await page.locator('.source-warn').count()) === 0)
check('저장 버튼 위 안내도 사라짐', (await page.locator('.flash.is-warn').count()) === 0)
await page.getByRole('button', { name: /짧은 명언·인용/ }).click()
await page.waitForTimeout(250)
check('샘플을 바꿔도 내 출처는 유지', (await page.locator('#source').inputValue()) === '@내블로그')
await page.getByRole('button', { name: '빈 카드로 시작' }).click()
await page.waitForTimeout(300)
check('빈 카드: 제목 비움', (await page.locator('#title').inputValue()) === '')
check('빈 카드: 1장', (await page.locator('canvas.preview-canvas').getAttribute('data-total')) === '1')
check('빈 카드 안내', (await page.locator('.flash').innerText()).includes('빈 카드'))

console.log('\n전체 장 PNG 저장')
await page.getByRole('button', { name: /4060 AI 비서 활용법/ }).click()
await page.waitForTimeout(300)
const collected = []
const onDownload = (download) => collected.push(download)
page.on('download', onDownload)
await page.getByRole('button', { name: /전체 3장 PNG/ }).click()
const deadline = Date.now() + 15000
while (collected.length < 3 && Date.now() < deadline) await page.waitForTimeout(200)
page.off('download', onDownload)
check('3장 모두 다운로드 이벤트', collected.length === 3, String(collected.length))
const names = collected.map((download) => download.suggestedFilename())
check('파일 이름 01~03', names[0]?.includes('01of03') && names[1]?.includes('02of03') && names[2]?.includes('03of03'), names.join(' '))
let allOk = true
for (let index = 0; index < collected.length; index += 1) {
  const target = resolve(slidesDir, `cardnews_slide_${index + 1}.png`)
  await collected[index].saveAs(target)
  const info = pngSize(target)
  if (!info.png || info.width !== 1080 || info.height !== 1080) allOk = false
}
check('3장 모두 1080×1080 PNG', allOk)
const hashes = []
for (let index = 0; index < 3; index += 1) {
  hashes.push(createHash('sha256').update(readFileSync(resolve(slidesDir, `cardnews_slide_${index + 1}.png`))).digest('hex'))
}
check('장마다 다른 파일', new Set(hashes).size === 3)
await page.waitForTimeout(300)
check('전체 저장 안내', (await page.locator('.flash').innerText()).includes('3장'))

console.log('\nZIP 묶음 저장 (휴대폰 대비)')
const [zipDownload] = await Promise.all([
  page.waitForEvent('download'),
  page.getByRole('button', { name: '전체 3장 ZIP 저장' }).click(),
])
const zipPath = resolve(downloads, 'cardnews_slides_zip.zip')
await zipDownload.saveAs(zipPath)
check('ZIP 파일 이름', zipDownload.suggestedFilename() === 'cardnews-03slides-1080x1080.zip', zipDownload.suggestedFilename())
const zipEntries = unzipStore(readFileSync(zipPath))
check('ZIP 안에 3장', zipEntries.entries.length === 3, String(zipEntries.entries.length))
check(
  'ZIP 안 파일 이름 01~03',
  zipEntries.entries.map((entry) => entry.name).join(' ').includes('01of03') &&
    zipEntries.entries.map((entry) => entry.name).join(' ').includes('02of03') &&
    zipEntries.entries.map((entry) => entry.name).join(' ').includes('03of03'),
  zipEntries.entries.map((entry) => entry.name).join(' '),
)
let zipPngOk = zipEntries.entries.length === 3
for (const entry of zipEntries.entries) {
  const info = pngSizeOf(entry.data)
  if (!info.png || info.width !== 1080 || info.height !== 1080) zipPngOk = false
}
check('ZIP 안 모든 파일이 1080×1080 PNG', zipPngOk)
const zipHashes = zipEntries.entries.map((entry) => createHash('sha256').update(entry.data).digest('hex'))
check('ZIP 안 장마다 다른 그림', new Set(zipHashes).size === 3)
check(
  'ZIP 첫 장이 개별 저장 PNG 와 같음',
  zipHashes[0] === createHash('sha256').update(readFileSync(resolve(slidesDir, 'cardnews_slide_1.png'))).digest('hex'),
)
check('ZIP 저장 안내', (await page.locator('.flash').innerText()).includes('ZIP'))

console.log('\n최근 작업 자동 저장·복원')
await page.locator('#title').fill('저장 확인용 제목')
await page.waitForTimeout(900)
check('자동 저장 시간 표시', /자동 저장/.test(await page.locator('.save-state').innerText()))
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('canvas.preview-canvas')
await page.waitForFunction(() => document.fonts.check('16px Pretendard'))
check('새로 열어도 제목 유지', (await page.locator('#title').inputValue()) === '저장 확인용 제목')
check('복원 안내', (await page.locator('.flash').innerText()).includes('불러왔어요'))
await page.getByRole('button', { name: '처음 상태로' }).click()
await page.waitForTimeout(200)
check('되돌리기 확인 문구', (await page.locator('.confirm-row').innerText()).includes('지우고'))
await page.getByRole('button', { name: '지우고 되돌리기' }).click()
await page.waitForTimeout(400)
check('처음 샘플로 복귀', (await page.locator('#title').inputValue()) === '4060을 위한 AI 비서 활용법')
check('되돌림 안내', (await page.locator('.flash').innerText()).includes('되돌렸어요'))

console.log('\n디자인 규칙 실측')
const design = await page.evaluate(() => {
  const all = Array.from(document.querySelectorAll('body *'))
  const sizes = all
    .filter((el) => el.childElementCount === 0 && (el.textContent ?? '').trim() && el.getBoundingClientRect().width > 0)
    .map((el) => parseFloat(getComputedStyle(el).fontSize))
  const boxes = Array.from(document.querySelectorAll('.panel, .preview-panel, .canvas-frame, .confirm-row, .sample'))
  const both = boxes
    .filter((el) => {
      const style = getComputedStyle(el)
      return parseFloat(style.borderTopWidth) > 0 && style.boxShadow !== 'none'
    })
    .map((el) => el.className)
  return {
    minFont: Math.min(...sizes),
    both,
    bodyFont: getComputedStyle(document.body).fontSize,
    lineHeight: parseFloat(getComputedStyle(document.body).lineHeight) / 16,
    h1: document.querySelectorAll('h1').length,
  }
})
check('최소 글자 11px 이상', design.minFont >= 11, String(design.minFont))
check('본문 16px', design.bodyFont === '16px')
check('본문 줄 높이 1.5~1.65', design.lineHeight >= 1.5 && design.lineHeight <= 1.65, String(design.lineHeight))
check('h1 은 하나', design.h1 === 1, String(design.h1))
check('보더+그림자 동시 사용 0건', design.both.length === 0, design.both.join(' '))
check('카드 속 카드 0건', (await page.evaluate(() => document.querySelectorAll('.panel .panel, .preview-panel .panel, .canvas-frame .panel').length)) === 0)
check('제목·본문·출처 라벨 연결', await page.evaluate(() => {
  const ids = ['title', 'body', 'source']
  return ids.every((id) => document.querySelector(`label[for="${id}"]`) && document.getElementById(id))
}))
check('캔버스 대체 텍스트', (await page.locator('canvas.preview-canvas').getAttribute('aria-label')).includes('미리보기'))

console.log('\n키보드')
await page.reload({ waitUntil: 'networkidle' })
await page.waitForSelector('canvas.preview-canvas')
await page.keyboard.press('Tab')
check('첫 Tab 이 건너뛰기', await page.evaluate(() => document.activeElement?.classList.contains('skip-link')))
await page.keyboard.press('Enter')
await page.waitForTimeout(200)
check('건너뛰기로 본문 포커스', await page.evaluate(() => document.activeElement?.id === 'main'))

console.log('\n움직임 줄이기')
const rmCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce', locale: 'ko-KR' })
const rm = await rmCtx.newPage()
watch(rm, 'reduced-motion')
await rm.goto(BASE, { waitUntil: 'networkidle' })
await rm.waitForSelector('canvas.preview-canvas')
check('reduced motion 에서 전환 0.001ms', await rm.evaluate(() => parseFloat(getComputedStyle(document.querySelector('.btn')).transitionDuration) <= 0.001), await rm.evaluate(() => getComputedStyle(document.querySelector('.btn')).transitionDuration))
await rmCtx.close()

/* ── 말결 연동 수신 ─────────────────────────────────── */
console.log('\n말결 연동 수신 (URL 쿼리)')
const intakeCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const intakePage = await intakeCtx.newPage()
watch(intakePage, 'intake-query')
const intakeBody = '첫 문단입니다.\n\n둘째 문단입니다.\n\n셋째 문단입니다.'
await intakePage.goto(
  `${BASE}?title=${encodeURIComponent('말결에서 온 제목')}&body=${encodeURIComponent(intakeBody)}&source=${encodeURIComponent('@말결작가')}`,
  { waitUntil: 'networkidle' },
)
await intakePage.waitForSelector('canvas.preview-canvas')
await intakePage.waitForFunction(() => document.fonts.check('16px Pretendard'))
check('URL 제목이 채워짐', (await intakePage.locator('#title').inputValue()) === '말결에서 온 제목')
check('URL 본문이 채워짐', (await intakePage.locator('#body').inputValue()) === intakeBody)
check('URL 출처도 채워짐', (await intakePage.locator('#source').inputValue()) === '@말결작가')
check('문단 3개 → 3장', (await intakePage.locator('canvas.preview-canvas').getAttribute('data-total')) === '3')
check('수신 안내 문구', (await intakePage.locator('.flash').innerText()).includes('말결'))
check('수신 뒤 주소를 비움', !intakePage.url().includes('?'), intakePage.url())
await intakePage.locator('#title').fill('직접 고친 제목')
await intakePage.waitForTimeout(800)
await intakePage.reload({ waitUntil: 'networkidle' })
await intakePage.waitForSelector('canvas.preview-canvas')
check('새로 열면 고친 제목 유지 (수신 글이 다시 덮지 않음)', (await intakePage.locator('#title').inputValue()) === '직접 고친 제목')
await intakeCtx.close()

console.log('\n말결 연동 수신 (해시 · 설정 포함)')
const hashCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const hashPage = await hashCtx.newPage()
watch(hashPage, 'intake-hash')
await hashPage.goto(
  `${BASE}#title=${encodeURIComponent('해시로 온 글')}&body=${encodeURIComponent('가나다\n\n라마바')}&theme=navy&ratio=portrait&fontStep=large`,
  { waitUntil: 'networkidle' },
)
await hashPage.waitForSelector('canvas.preview-canvas')
await hashPage.waitForFunction(() => document.fonts.check('16px Pretendard'))
check('해시 제목이 채워짐', (await hashPage.locator('#title').inputValue()) === '해시로 온 글')
check('해시 본문 2장', (await hashPage.locator('canvas.preview-canvas').getAttribute('data-total')) === '2')
check('해시 테마 적용', (await hashPage.locator('canvas.preview-canvas').getAttribute('data-theme')) === '딥 네이비')
check('해시 비율 적용', (await hashPage.locator('canvas.preview-canvas').getAttribute('data-height')) === '1350')
check('해시 글자 크기 적용', (await hashPage.locator('canvas.preview-canvas').getAttribute('data-font-px')) === '68')
check('해시도 주소를 비움', !hashPage.url().includes('#'), hashPage.url())
await hashCtx.close()

console.log('\n이미 열린 탭에서 해시 링크로 다시 수신 (P3)')
const againCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const againPage = await againCtx.newPage()
watch(againPage, 'intake-hashchange')
await againPage.goto(BASE, { waitUntil: 'networkidle' })
await againPage.waitForSelector('canvas.preview-canvas')
const titleBeforeAgain = await againPage.locator('#title').inputValue()
await againPage.evaluate(() => {
  window.location.hash = `#title=${encodeURIComponent('다시 온 글')}&body=${encodeURIComponent('해시로 다시 넣은 본문입니다.\n\n두 번째 장입니다.')}`
})
await againPage.waitForTimeout(600)
check('이미 열린 탭에서도 해시 글을 받음', (await againPage.locator('#title').inputValue()) === '다시 온 글', `${titleBeforeAgain} → ${await againPage.locator('#title').inputValue()}`)
check('다시 받은 글도 2장', (await againPage.locator('canvas.preview-canvas').getAttribute('data-total')) === '2')
check('다시 받은 뒤 해시를 비움', !againPage.url().includes('#'), againPage.url())

console.log('\n긴 글 열쇠로 수신 (P3)')
const token = 'fixcheck12'
const longStoreBody = Array.from({ length: 30 }, (_, index) => `${index + 1}번째 아주 긴 카드 본문 줄입니다`).join('\n')
await againPage.evaluate(
  ([key, payload]) => localStorage.setItem(key, JSON.stringify(payload)),
  [`malgyeol.cardnews.intake.${token}`, { title: '말결 긴 글', body: longStoreBody }],
)
await againPage.goto(`${BASE}?i=${token}`, { waitUntil: 'networkidle' })
await againPage.waitForSelector('canvas.preview-canvas')
check('열쇠만으로 제목을 받음', (await againPage.locator('#title').inputValue()) === '말결 긴 글', await againPage.locator('#title').inputValue())
check('열쇠만으로 본문을 받음', (await againPage.locator('#body').inputValue()) === longStoreBody, String((await againPage.locator('#body').inputValue()).length))
check('열쇠 수신 안내', (await againPage.locator('.flash').innerText()).includes('말결'))
check('읽은 사본은 지움', (await againPage.evaluate((key) => localStorage.getItem(key) === null, `malgyeol.cardnews.intake.${token}`)))
await againCtx.close()

/* ── 데스크톱 스크린샷 ─────────────────────────────── */
await page.goto(BASE, { waitUntil: 'networkidle' })
await page.waitForSelector('canvas.preview-canvas')
await page.waitForTimeout(500)
await page.screenshot({ path: resolve(downloads, 'cardnews_maker_desktop.png') })
await page.screenshot({ path: resolve(downloads, 'cardnews_maker_desktop_full.png'), fullPage: true })

/* ── 노트북 첫 화면 1366×768 · 1280×800 ─────────────── */

function firstScreenMetrics(targetPage) {
  return targetPage.evaluate(() => {
    const box = (selector) => {
      const el = document.querySelector(selector)
      if (!el) return null
      const rect = el.getBoundingClientRect()
      return { top: Math.round(rect.top), bottom: Math.round(rect.bottom) }
    }
    const canvas = document.querySelector('canvas.preview-canvas')
    const rect = canvas.getBoundingClientRect()
    return {
      vh: window.innerHeight,
      current: box('.actions .btn-primary'),
      all: box('.actions .btn-secondary'),
      zip: box('.actions .btn-zip'),
      flash: box('.flash'),
      shownRatio: rect.width / rect.height,
      canvasRatio: canvas.width / canvas.height,
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    }
  })
}

async function checkLaptop(label, width, height, shot) {
  console.log(`\n노트북 첫 화면 (${label})`)
  const ctx = await browser.newContext({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
  const laptop = await ctx.newPage()
  watch(laptop, `laptop-${width}`)
  await laptop.goto(BASE, { waitUntil: 'networkidle' })
  await laptop.waitForSelector('canvas.preview-canvas')
  await laptop.waitForFunction(() => document.fonts.check('16px Pretendard'))
  await laptop.waitForTimeout(300)

  const screen = await firstScreenMetrics(laptop)
  check(
    `${label}: 현재 장 PNG 버튼이 스크롤 없이 첫 화면 안`,
    !!screen.current && screen.current.bottom <= screen.vh,
    JSON.stringify(screen.current),
  )
  check(
    `${label}: 전체 장 PNG 버튼이 스크롤 없이 첫 화면 안`,
    !!screen.all && screen.all.bottom <= screen.vh,
    JSON.stringify(screen.all),
  )
  check(
    `${label}: 저장 안내 줄까지 첫 화면 안`,
    !!screen.flash && screen.flash.bottom <= screen.vh,
    JSON.stringify(screen.flash),
  )
  check(
    `${label}: ZIP 저장 버튼도 첫 화면 안`,
    !!screen.zip && screen.zip.bottom <= screen.vh,
    JSON.stringify(screen.zip),
  )
  check(
    `${label}: 저장 버튼 글자가 잘리지 않음`,
    await laptop.evaluate(() =>
      Array.from(document.querySelectorAll('.actions .btn')).every((el) => el.scrollWidth <= el.clientWidth + 1),
    ),
  )
  check(
    `${label}: 미리보기가 카드 비율 그대로`,
    Math.abs(screen.shownRatio - screen.canvasRatio) < 0.02,
    `${screen.shownRatio.toFixed(3)} vs ${screen.canvasRatio.toFixed(3)}`,
  )
  check(`${label}: 가로 스크롤 없음`, !screen.overflow)
  await laptop.screenshot({ path: resolve(downloads, shot) })

  await laptop.getByRole('button', { name: /세로형 4:5/ }).click()
  await laptop.waitForTimeout(300)
  const portraitScreen = await firstScreenMetrics(laptop)
  check(
    `${label} 세로형: 전체 장 PNG 버튼이 첫 화면 안`,
    !!portraitScreen.all && portraitScreen.all.bottom <= portraitScreen.vh,
    JSON.stringify(portraitScreen.all),
  )
  check(
    `${label} 세로형: 미리보기 비율 4:5 유지`,
    Math.abs(portraitScreen.shownRatio - 1080 / 1350) < 0.02,
    portraitScreen.shownRatio.toFixed(3),
  )
  await laptop.screenshot({ path: resolve(downloads, shot.replace(/\.png$/, '_portrait.png')) })
  await ctx.close()
}

await checkLaptop('1366×768', 1366, 768, 'cardnews_maker_v3_1366x768.png')
await checkLaptop('1280×800', 1280, 800, 'cardnews_maker_v3_1280x800.png')

/* ── 태블릿 768 ─────────────────────────────────────── */
console.log('\n태블릿 (768×1024)')
const tabletCtx = await browser.newContext({ viewport: { width: 768, height: 1024 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
const tablet = await tabletCtx.newPage()
watch(tablet, 'tablet')
await tablet.goto(BASE, { waitUntil: 'networkidle' })
await tablet.waitForSelector('canvas.preview-canvas')
check('태블릿 가로 스크롤 없음', !(await tablet.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)))
check('태블릿은 한 열', await tablet.evaluate(() => getComputedStyle(document.querySelector('.layout')).gridTemplateColumns.split(' ').length === 1))
await tabletCtx.close()

/* ── 모바일 390 ─────────────────────────────────────── */
console.log('\n모바일 (390×844, 터치)')
const mobileCtx = await browser.newContext({
  viewport: { width: 390, height: 844 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 2,
  locale: 'ko-KR',
  timezoneId: 'Asia/Seoul',
})
const mobile = await mobileCtx.newPage()
watch(mobile, 'mobile')
await mobile.goto(BASE, { waitUntil: 'networkidle' })
await mobile.waitForSelector('canvas.preview-canvas')
await mobile.waitForFunction(() => document.fonts.check('16px Pretendard'))
check('모바일 가로 스크롤 없음', !(await mobile.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)))
check('모바일 ZIP 안내 보임', await mobile.locator('.tip-mobile').isVisible())
check('모바일에서는 데스크톱 안내 숨김', !(await mobile.locator('.tip-desktop').isVisible()))
check('모바일 ZIP 버튼이 한 줄 전체 폭', await mobile.evaluate(() => {
  const zip = document.querySelector('.actions .btn-zip').getBoundingClientRect()
  const actions = document.querySelector('.actions').getBoundingClientRect()
  return Math.abs(zip.width - actions.width) < 2 && zip.height >= 44
}))
check('모바일 미리보기 폭 맞춤', await mobile.evaluate(() => {
  const canvas = document.querySelector('canvas.preview-canvas')
  return canvas.getBoundingClientRect().width <= 390 - 32
}))
const targets = await mobile.evaluate(() => {
  const selector = 'button, input:not([type="hidden"]), select, textarea'
  const bad = []
  for (const el of Array.from(document.querySelectorAll(selector))) {
    const rect = el.getBoundingClientRect()
    if (rect.width === 0 && rect.height === 0) continue
    const style = getComputedStyle(el)
    if (style.display === 'none' || style.visibility === 'hidden') continue
    if (rect.width < 44 || rect.height < 44) bad.push(`${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]} ${Math.round(rect.width)}×${Math.round(rect.height)}`)
  }
  return bad
})
check('터치 타깃 44×44 이상', targets.length === 0, targets.slice(0, 6).join(' / '))
await mobile.evaluate(() => window.scrollTo(0, 0))
await mobile.waitForTimeout(200)
await mobile.screenshot({ path: resolve(downloads, 'cardnews_maker_mobile.png') })
await mobile.screenshot({ path: resolve(downloads, 'cardnews_maker_mobile_full.png'), fullPage: true })
await mobile.getByRole('button', { name: '다음 장' }).click()
await mobile.waitForTimeout(200)
check('모바일에서도 장 넘김', (await mobile.locator('.slide-count').innerText()).replace(/\s+/g, ' ') === '2 / 3')
await mobile.locator('.preview-panel').scrollIntoViewIfNeeded()
await mobile.waitForTimeout(200)
await mobile.screenshot({ path: resolve(downloads, 'cardnews_maker_mobile_preview.png') })

console.log('\n모바일 미리보기 바로가기 (P3)')
await mobile.evaluate(() => window.scrollTo(0, 0))
await mobile.waitForTimeout(200)
check('모바일: 카드 미리보기 바로가기 보임', await mobile.locator('.preview-jump').isVisible())
const jumpTop = await mobile.locator('.preview-jump').evaluate((el) => Math.round(el.getBoundingClientRect().top))
check('모바일: 바로가기가 첫 화면 안', jumpTop >= 0 && jumpTop < 844, String(jumpTop))
await mobile.locator('.preview-jump').click()
await mobile.waitForTimeout(700)
const previewTop = await mobile.locator('.preview-panel').evaluate((el) => Math.round(el.getBoundingClientRect().top))
check('모바일: 바로가기를 누르면 미리보기가 화면에 들어옴', previewTop < 844 && previewTop > -40, String(previewTop))
check('모바일: 바로가기 누른 뒤 가로 스크롤 없음', !(await mobile.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1)))
await mobile.evaluate(() => window.scrollTo(0, 0))
await mobile.waitForTimeout(200)
await mobile.screenshot({ path: resolve(downloads, 'cardnews_maker_mobile_jump.png') })

console.log('\n320px')
const smallCtx = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, locale: 'ko-KR' })
const small = await smallCtx.newPage()
watch(small, 'small')
await small.goto(BASE, { waitUntil: 'networkidle' })
await small.waitForSelector('canvas.preview-canvas')
check('320px 가로 스크롤 없음', await small.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1))
await smallCtx.close()

/* ── 콘솔 ───────────────────────────────────────────── */
console.log('\n콘솔')
check('콘솔·페이지 오류 0건', problems.length === 0, JSON.stringify(problems.slice(0, 4)))

writeFileSync(
  resolve(slidesDir, 'README.txt'),
  'cardnews_slide_1~3.png — scripts/browser-check.mjs 가 내려받은 실제 저장 PNG\n',
)

await browser.close()
if (server) server.close()

console.log(`\n결과: ${checks - failed}/${checks} 통과`)
console.log('스크린샷: downloads/cardnews_maker_desktop.png, downloads/cardnews_maker_mobile.png')
if (failed) process.exit(1)

/* ── 도우미 ─────────────────────────────────────────────── */

async function canvasPixel(targetPage, x, y) {
  return targetPage.evaluate(
    ([px, py]) => {
      const canvas = document.querySelector('canvas.preview-canvas')
      const ctx = canvas.getContext('2d')
      return Array.from(ctx.getImageData(px, py, 1, 1).data)
    },
    [x, y],
  )
}

async function canvasSignature(targetPage) {
  return targetPage.evaluate(() => {
    const canvas = document.querySelector('canvas.preview-canvas')
    const ctx = canvas.getContext('2d')
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let hash = 2166136261
    for (let i = 0; i < data.length; i += 97) {
      hash ^= data[i]
      hash = Math.imul(hash, 16777619) >>> 0
    }
    return hash
  })
}

function pngSize(path) {
  const buffer = readFileSync(path)
  return pngSizeOf(buffer)
}

function pngSizeOf(buffer) {
  if (buffer.length < 24 || buffer.toString('ascii', 1, 4) !== 'PNG') return { png: false, width: 0, height: 0, bytes: buffer.length }
  return {
    png: true,
    width: buffer.readUInt32BE(16),
    height: buffer.readUInt32BE(20),
    bytes: buffer.length,
  }
}

/** store 방식 ZIP을 Node에서 다시 풀어 검사한다. */
function unzipStore(buffer) {
  const entries = []
  let offset = 0
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const flags = buffer.readUInt16LE(offset + 6)
    const method = buffer.readUInt16LE(offset + 8)
    const crc = buffer.readUInt32LE(offset + 14)
    const size = buffer.readUInt32LE(offset + 18)
    const nameLen = buffer.readUInt16LE(offset + 26)
    const extraLen = buffer.readUInt16LE(offset + 28)
    const name = buffer.toString('utf8', offset + 30, offset + 30 + nameLen)
    const start = offset + 30 + nameLen + extraLen
    entries.push({ name, flags, method, crc, data: buffer.subarray(start, start + size) })
    offset = start + size
  }
  return { entries }
}

async function comparePngToCanvas(targetPage, path, points) {
  const dataUrl = `data:image/png;base64,${readFileSync(path).toString('base64')}`
  const result = await targetPage.evaluate(
    async ({ url, samples }) => {
      const image = new Image()
      image.src = url
      await image.decode()
      const canvas = document.createElement('canvas')
      canvas.width = image.naturalWidth
      canvas.height = image.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(image, 0, 0)
      const preview = document.querySelector('canvas.preview-canvas')
      const previewCtx = preview.getContext('2d')
      const matches = []
      for (const [x, y] of samples) {
        if (x >= canvas.width || y >= canvas.height) continue
        const a = Array.from(ctx.getImageData(x, y, 1, 1).data)
        const b = Array.from(previewCtx.getImageData(x, y, 1, 1).data)
        matches.push(a.every((value, index) => value === b[index]))
      }
      return { width: canvas.width, height: canvas.height, matches }
    },
    { url: dataUrl, samples: points },
  )
  return { same: result.matches.length > 0 && result.matches.every(Boolean), checked: result.matches.length }
}
