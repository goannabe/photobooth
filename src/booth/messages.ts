// Single source of truth for everything sent over the PeerJS data channel (SPEC §6).

export type ColourMode = 'colour' | 'bw'
export type ShootMode = 'turns' | 'together'
export type CheerKind = 'heart' | 'clap' | 'star'
export type Side = 'host' | 'guest'

export type FrameCount = 4 | 6

export interface BoothSettings {
  colourMode: ColourMode
  frameId: string
  mode: ShootMode
  frameCount: FrameCount
  showText: boolean // caption + date stamp under the photos
}

export interface Sticker {
  id: string
  kind: string // doodle id, see booth/doodles.ts
  x: number // 0–1, relative to strip width
  y: number // 0–1, relative to strip height
  scale: number
  rotation: number // degrees
}

export type BoothMessage =
  | { type: 'hello'; mirror: boolean; settings?: BoothSettings }
  | { type: 'settings'; settings: BoothSettings }
  | { type: 'ready'; ready: boolean }
  | { type: 'mirror'; mirror: boolean }
  | { type: 'countdown-start'; frame: number; startsAt: number; stamp: string }
  | { type: 'shot'; frame: number; image: string }
  | { type: 'retake-frame'; frame: number }
  | { type: 'retake-all' }
  | { type: 'caption'; text: string }
  | { type: 'stickers'; stickers: Sticker[] }
  | { type: 'cheer'; kind: CheerKind }
  | { type: 'ping'; t0: number }
  | { type: 'pong'; t0: number; t1: number }
  | { type: 'room-full' }
  | { type: 'leave' }

export const FRAME_COUNTS: FrameCount[] = [4, 6]
export const MAX_FRAMES = 6
export const MAX_CAPTION = 40
export const MAX_STICKERS = 24
const MAX_IMAGE_CHARS = 4_000_000

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v)
const isFrame = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < MAX_FRAMES
const isBool = (v: unknown): v is boolean => typeof v === 'boolean'

export function isSettings(v: unknown): v is BoothSettings {
  return (
    isObj(v) &&
    (v.colourMode === 'colour' || v.colourMode === 'bw') &&
    typeof v.frameId === 'string' &&
    v.frameId.length < 40 &&
    (v.mode === 'turns' || v.mode === 'together') &&
    (v.frameCount === 4 || v.frameCount === 6) &&
    isBool(v.showText)
  )
}

function isSticker(v: unknown): v is Sticker {
  return (
    isObj(v) &&
    typeof v.id === 'string' &&
    v.id.length < 40 &&
    typeof v.kind === 'string' &&
    v.kind.length < 40 &&
    isNum(v.x) &&
    isNum(v.y) &&
    isNum(v.scale) &&
    isNum(v.rotation)
  )
}

/** Defensive parse of anything that arrives from the partner. Unknown or malformed → null (ignored). */
export function parseMessage(raw: unknown): BoothMessage | null {
  if (!isObj(raw) || typeof raw.type !== 'string') return null
  const m = raw
  switch (m.type) {
    case 'hello':
      return isBool(m.mirror) ? { type: 'hello', mirror: m.mirror, settings: isSettings(m.settings) ? m.settings : undefined } : null
    case 'settings':
      return isSettings(m.settings) ? { type: 'settings', settings: m.settings } : null
    case 'ready':
      return isBool(m.ready) ? { type: 'ready', ready: m.ready } : null
    case 'mirror':
      return isBool(m.mirror) ? { type: 'mirror', mirror: m.mirror } : null
    case 'countdown-start':
      return isFrame(m.frame) && isNum(m.startsAt) && typeof m.stamp === 'string' && m.stamp.length < 40
        ? { type: 'countdown-start', frame: m.frame, startsAt: m.startsAt, stamp: m.stamp }
        : null
    case 'shot':
      return isFrame(m.frame) &&
        typeof m.image === 'string' &&
        m.image.startsWith('data:image/jpeg;base64,') &&
        m.image.length < MAX_IMAGE_CHARS
        ? { type: 'shot', frame: m.frame, image: m.image }
        : null
    case 'retake-frame':
      return isFrame(m.frame) ? { type: 'retake-frame', frame: m.frame } : null
    case 'retake-all':
      return { type: 'retake-all' }
    case 'caption':
      return typeof m.text === 'string' ? { type: 'caption', text: m.text.slice(0, MAX_CAPTION) } : null
    case 'stickers':
      return Array.isArray(m.stickers) && m.stickers.length <= MAX_STICKERS && m.stickers.every(isSticker)
        ? { type: 'stickers', stickers: m.stickers }
        : null
    case 'cheer':
      return m.kind === 'heart' || m.kind === 'clap' || m.kind === 'star' ? { type: 'cheer', kind: m.kind } : null
    case 'ping':
      return isNum(m.t0) ? { type: 'ping', t0: m.t0 } : null
    case 'pong':
      return isNum(m.t0) && isNum(m.t1) ? { type: 'pong', t0: m.t0, t1: m.t1 } : null
    case 'room-full':
      return { type: 'room-full' }
    case 'leave':
      return { type: 'leave' }
    default:
      return null
  }
}

/** Turns mode: host poses the odd frames (1, 3, 5 → index 0, 2, 4), partner the even ones. */
export const poserOf = (frame: number): Side => (frame % 2 === 0 ? 'host' : 'guest')

export interface FrameShots {
  host?: string
  guest?: string
}

export function isFrameComplete(shot: FrameShots, mode: ShootMode): boolean {
  if (mode === 'together') return !!shot.host && !!shot.guest
  // Turns: exactly one person poses per frame, so any still fills the slot.
  return !!(shot.host || shot.guest)
}

export function nextMissingFrame(shots: FrameShots[], mode: ShootMode): number {
  return shots.findIndex((s) => !isFrameComplete(s, mode))
}

export const emptyShots = (count: number): FrameShots[] => Array.from({ length: count }, () => ({}))
