import type { FontStepId, RatioId, ThemeId } from './theme'

export interface Sample {
  id: string
  name: string
  note: string
  title: string
  body: string
  source: string
  ratio: RatioId
  fontStep: FontStepId
  theme: ThemeId
}

/** 샘플에 들어 있는 기본 출처 — 이 값이 그대로 저장되면 남의 아이디가 찍히므로 화면에서 바꾸라고 알린다. */
export const DEFAULT_SAMPLE_SOURCE = '@지식줍줍'

export function isSampleSource(source: string): boolean {
  return source.trim() === DEFAULT_SAMPLE_SOURCE
}

export const SAMPLES: Sample[] = [
  {
    id: 'ai-assistant',
    name: '4060 AI 비서 활용법',
    note: '세 장 · 정사각형 · 아주 크게',
    title: '4060을 위한 AI 비서 활용법',
    body: [
      '말로 물어보면 됩니다.',
      '"이번 주 병원 일정 정리해 줘"처럼',
      '평소 말하듯 부탁하세요.',
      '',
      '사진도 보여 줄 수 있습니다.',
      '약 봉투를 찍어 "언제 먹는 약인지"',
      '물어보면 됩니다.',
      '',
      '처음엔 한 가지만 익히세요.',
      '익숙해지면 쓰는 일이 자연스럽게 늘어납니다.',
    ].join('\n'),
    source: '@지식줍줍',
    ratio: 'square',
    fontStep: 'xlarge',
    theme: 'cream',
  },
  {
    id: 'health',
    name: '오늘의 건강 꿀팁',
    note: '세 장 · 세로형 · 크게',
    title: '오늘의 건강 꿀팁 3가지',
    body: [
      '하루 30분, 숨이 조금 찰 정도로',
      '걷는 것만으로도 충분합니다.',
      '',
      '물은 목이 마르기 전에',
      '한 잔씩 나눠 마시세요.',
      '',
      '잠들기 한 시간 전에는',
      '휴대폰 화면을 잠시 내려놓아 보세요.',
    ].join('\n'),
    source: '@지식줍줍',
    ratio: 'portrait',
    fontStep: 'large',
    theme: 'forest',
  },
  {
    id: 'quote',
    name: '짧은 명언·인용',
    note: '두 장 · 세로형 · 아주 크게',
    title: '오늘의 한 줄',
    body: [
      '서두르지 않아도 괜찮습니다.',
      '오늘 해야 할 일 하나만',
      '해내면 됩니다.',
      '',
      '나이가 들수록 새로운 것을',
      '배우는 시간이 가장 쓸모 있는',
      '투자입니다.',
    ].join('\n'),
    source: '@지식줍줍',
    ratio: 'portrait',
    fontStep: 'xlarge',
    theme: 'charcoal',
  },
]

export const SAMPLE_BY_ID = Object.fromEntries(SAMPLES.map((sample) => [sample.id, sample])) as Record<
  string,
  Sample
>
