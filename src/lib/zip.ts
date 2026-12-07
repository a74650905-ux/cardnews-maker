/**
 * 아주 작은 ZIP 생성기 — 외부 라이브러리 없이 store(무압축) 방식만 쓴다.
 *
 * PNG는 이미 압축된 파일이라 다시 압축해도 크게 줄지 않는다. 그래서 압축 알고리즘 없이
 * 파일을 그대로 담고 CRC32만 계산한다. 덕분에 사파리·카톡 인앱 브라우저에서도
 * 여러 장을 한 파일로 받을 수 있고, 만든 ZIP은 표준 도구로 그대로 열린다.
 */

export interface ZipEntry {
  name: string
  data: Uint8Array
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n += 1) {
    let c = n
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff
  for (let index = 0; index < data.length; index += 1) {
    crc = CRC_TABLE[(crc ^ data[index]) & 0xff] ^ (crc >>> 8)
  }
  return (crc ^ 0xffffffff) >>> 0
}

function dosStamp(date: Date): { time: number; date: number } {
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1)
  const day = ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate()
  return { time, date: day }
}

function safeName(name: string): string {
  return name.replace(/\\/g, '/').replace(/^\/+/, '').replace(/[\u0000-\u001f]/g, '') || 'file'
}

/** store 방식 ZIP 바이트를 만든다. */
export function createZip(entries: ZipEntry[], now: Date = new Date()): Uint8Array {
  const encoder = new TextEncoder()
  const stamp = dosStamp(now)
  const prepared = entries.map((entry) => {
    const nameBytes = encoder.encode(safeName(entry.name))
    return { nameBytes, data: entry.data, crc: crc32(entry.data) }
  })

  let localSize = 0
  let centralSize = 0
  for (const item of prepared) {
    localSize += 30 + item.nameBytes.length + item.data.length
    centralSize += 46 + item.nameBytes.length
  }
  const total = localSize + centralSize + 22
  const buffer = new ArrayBuffer(total)
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)
  let offset = 0

  const central: { offset: number; item: (typeof prepared)[number] }[] = []

  for (const item of prepared) {
    central.push({ offset, item })
    view.setUint32(offset, 0x04034b50, true)
    view.setUint16(offset + 4, 20, true) // version needed
    view.setUint16(offset + 6, 0x0800, true) // UTF-8 파일 이름
    view.setUint16(offset + 8, 0, true) // store
    view.setUint16(offset + 10, stamp.time, true)
    view.setUint16(offset + 12, stamp.date, true)
    view.setUint32(offset + 14, item.crc, true)
    view.setUint32(offset + 18, item.data.length, true)
    view.setUint32(offset + 22, item.data.length, true)
    view.setUint16(offset + 26, item.nameBytes.length, true)
    view.setUint16(offset + 28, 0, true)
    offset += 30
    bytes.set(item.nameBytes, offset)
    offset += item.nameBytes.length
    bytes.set(item.data, offset)
    offset += item.data.length
  }

  const centralStart = offset
  for (const record of central) {
    const { item } = record
    view.setUint32(offset, 0x02014b50, true)
    view.setUint16(offset + 4, 20, true) // made by
    view.setUint16(offset + 6, 20, true) // version needed
    view.setUint16(offset + 8, 0x0800, true)
    view.setUint16(offset + 10, 0, true)
    view.setUint16(offset + 12, stamp.time, true)
    view.setUint16(offset + 14, stamp.date, true)
    view.setUint32(offset + 16, item.crc, true)
    view.setUint32(offset + 20, item.data.length, true)
    view.setUint32(offset + 24, item.data.length, true)
    view.setUint16(offset + 28, item.nameBytes.length, true)
    view.setUint16(offset + 30, 0, true) // extra
    view.setUint16(offset + 32, 0, true) // comment
    view.setUint16(offset + 34, 0, true) // disk
    view.setUint16(offset + 36, 0, true) // internal attr
    view.setUint32(offset + 38, 0, true) // external attr
    view.setUint32(offset + 42, record.offset, true)
    offset += 46
    bytes.set(item.nameBytes, offset)
    offset += item.nameBytes.length
  }

  view.setUint32(offset, 0x06054b50, true)
  view.setUint16(offset + 4, 0, true)
  view.setUint16(offset + 6, 0, true)
  view.setUint16(offset + 8, prepared.length, true)
  view.setUint16(offset + 10, prepared.length, true)
  view.setUint32(offset + 12, offset - centralStart, true)
  view.setUint32(offset + 16, centralStart, true)
  view.setUint16(offset + 20, 0, true)
  offset += 22

  if (offset !== total) throw new Error('ZIP 크기 계산이 맞지 않습니다.')
  return bytes
}

export function zipBlob(entries: ZipEntry[], now?: Date): Blob {
  const bytes = createZip(entries, now)
  return new Blob([bytes.buffer as ArrayBuffer], { type: 'application/zip' })
}
