// Unambiguous alphabet: no 0/O, 1/I/L.
const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 8

/** Prefix keeps our IDs from colliding with other apps on the shared public PeerJS broker. */
export const peerIdFor = (code: string) => `booth4two-${code.toLowerCase()}`

export function generateRoomCode(): string {
  // Rejection sampling so every character is equally likely.
  const out: string[] = []
  const limit = 256 - (256 % ALPHABET.length)
  while (out.length < CODE_LENGTH) {
    const bytes = crypto.getRandomValues(new Uint8Array(16))
    for (const b of bytes) {
      if (b < limit && out.length < CODE_LENGTH) out.push(ALPHABET[b % ALPHABET.length])
    }
  }
  return out.join('')
}

/** Accepts "abcd-efgh", "ABCD EFGH", a full link, etc. Returns null if it can't be a code. */
export function normaliseRoomCode(input: string): string | null {
  const fromLink = input.match(/[?&]room=([^&#\s]+)/i)
  const raw = (fromLink ? decodeURIComponent(fromLink[1]) : input).toUpperCase().replace(/[^A-Z0-9]/g, '')
  if (raw.length !== CODE_LENGTH) return null
  for (const ch of raw) if (!ALPHABET.includes(ch)) return null
  return raw
}

export const formatRoomCode = (code: string) => `${code.slice(0, 4)}-${code.slice(4)}`

export function roomLink(code: string): string {
  const url = new URL(window.location.href)
  url.search = ''
  url.hash = ''
  url.searchParams.set('room', code)
  return url.toString()
}
