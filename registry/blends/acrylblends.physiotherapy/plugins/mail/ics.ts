/** iCalendar (RFC 5545) generation for appointment emails and the .ics download: Europe/Vienna local times with a VTIMEZONE block. */

export interface IcsInput {
  readonly uid: string
  readonly sequence: number
  readonly status: 'requested' | 'confirmed' | 'cancelled'
  readonly summary: string
  readonly description: string
  readonly location: string
  readonly date: string
  readonly startMin: number
  readonly durationMin: number
  readonly now: Date
}

const VTIMEZONE = [
  'BEGIN:VTIMEZONE',
  'TZID:Europe/Vienna',
  'BEGIN:DAYLIGHT',
  'TZOFFSETFROM:+0100',
  'TZOFFSETTO:+0200',
  'TZNAME:CEST',
  'DTSTART:19700329T020000',
  'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU',
  'END:DAYLIGHT',
  'BEGIN:STANDARD',
  'TZOFFSETFROM:+0200',
  'TZOFFSETTO:+0100',
  'TZNAME:CET',
  'DTSTART:19701025T030000',
  'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU',
  'END:STANDARD',
  'END:VTIMEZONE',
]

/** Escapes a TEXT property value: backslash, semicolon, comma and newlines. */
export function icsEscape(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\r\n', '\\n')
    .replaceAll('\n', '\\n')
}

/** Folds a content line at 75 octets (UTF-8), continuation lines starting with one space. */
export function foldLine(line: string): string {
  const encoder = new TextEncoder()
  if (encoder.encode(line).length <= 75) return line
  const pieces: string[] = []
  let current = ''
  let bytes = 0
  let limit = 75
  for (const char of line) {
    const size = encoder.encode(char).length
    if (bytes + size > limit) {
      pieces.push(current)
      current = ` ${char}`
      bytes = 1 + size
      limit = 75
    } else {
      current += char
      bytes += size
    }
  }
  if (current !== '') pieces.push(current)
  return pieces.join('\r\n')
}

const pad = (value: number, length = 2): string => String(value).padStart(length, '0')

/** YYYY-MM-DD + minutes -> YYYYMMDDTHHMMSS (local time, no zone suffix: the TZID names the zone). */
export function icsLocal(date: string, minutes: number): string {
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const hours = Math.floor(minutes / 60)
  const mins = minutes % 60
  return `${pad(year, 4)}${pad(month)}${pad(day)}T${pad(hours)}${pad(mins)}00`
}

export function icsUtc(instant: Date): string {
  return `${pad(instant.getUTCFullYear(), 4)}${pad(instant.getUTCMonth() + 1)}${pad(instant.getUTCDate())}T${pad(instant.getUTCHours())}${pad(instant.getUTCMinutes())}${pad(instant.getUTCSeconds())}Z`
}

function endLocal(date: string, startMin: number, durationMin: number): string {
  const total = startMin + durationMin
  const dayOffset = Math.floor(total / 1440)
  const minutes = total % 1440
  if (dayOffset === 0) return icsLocal(date, minutes)
  const [year, month, day] = date.split('-').map(Number) as [number, number, number]
  const next = new Date(Date.UTC(year, month - 1, day + dayOffset))
  const nextDate = `${pad(next.getUTCFullYear(), 4)}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
  return icsLocal(nextDate, minutes)
}

export function buildIcs(input: IcsInput): string {
  const status = input.status === 'confirmed' ? 'CONFIRMED' : input.status === 'requested' ? 'TENTATIVE' : 'CANCELLED'
  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//ACRYL Physiotherapy//Termin//DE',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...VTIMEZONE,
    'BEGIN:VEVENT',
    `UID:${icsEscape(input.uid)}`,
    `DTSTAMP:${icsUtc(input.now)}`,
    `SEQUENCE:${String(input.sequence)}`,
    `STATUS:${status}`,
    `DTSTART;TZID=Europe/Vienna:${icsLocal(input.date, input.startMin)}`,
    `DTEND;TZID=Europe/Vienna:${endLocal(input.date, input.startMin, input.durationMin)}`,
    `SUMMARY:${icsEscape(input.summary)}`,
    `LOCATION:${icsEscape(input.location)}`,
    `DESCRIPTION:${icsEscape(input.description)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return `${lines.map(foldLine).join('\r\n')}\r\n`
}
