/**
 * `+ 장 나누기` 버튼이 하는 일.
 * 커서(또는 선택 영역) 자리에 빈 줄을 넣어 다음 장으로 나누고, 커서를 새 문단 맨 앞에 둔다.
 * 4060 사용자가 엔터를 두 번 누르는 규칙을 몰라도 되도록, 여러 번 눌러도 빈 줄이 쌓이지 않게 한다.
 */
export interface BreakResult {
  text: string
  /** 빈 줄을 넣은 뒤 커서를 둘 위치 */
  caret: number
}

export function insertPageBreak(value: string, start: number, end: number): BreakResult {
  const length = value.length
  const from = Math.max(0, Math.min(start, length))
  const to = Math.max(from, Math.min(end, length))

  // 커서 앞쪽의 줄바꿈·끝 공백은 걷어내고, 뒤쪽의 줄바꿈도 걷어내 빈 줄이 겹치지 않게 한다.
  const head = value.slice(0, from).replace(/[ \t]+$/g, '').replace(/\n+$/g, '')
  const tail = value.slice(to).replace(/^\n+/g, '')
  const separator = head ? '\n\n' : ''
  const text = `${head}${separator}${tail}`
  return { text, caret: head.length + separator.length }
}
