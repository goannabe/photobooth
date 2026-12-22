// PeerJS wrapper: host/join a room, lock it at two people, keep the media call
// and data channel alive, and estimate clock offset for the shared countdown.
// The public PeerJS broker only introduces the two browsers; after that,
// video and messages go directly peer-to-peer (SPEC §4–5).

import Peer, { type DataConnection, type MediaConnection } from 'peerjs'
import { type BoothMessage, parseMessage, type Side } from './messages'
import { peerIdFor } from './roomCode'

export type RoomProblem =
  | 'code-taken' // host: someone already has this code on the broker (retry with a new one)
  | 'bad-code' // guest: nobody is hosting that code
  | 'room-full'
  | 'broker-down'
  | 'connection-failed'
  | 'unsupported'

export type RoomEvent =
  | { kind: 'registered' } // host is listed on the broker, waiting
  | { kind: 'partner-joined' }
  | { kind: 'partner-stream'; stream: MediaStream }
  | { kind: 'message'; msg: BoothMessage }
  | { kind: 'partner-left' }
  | { kind: 'problem'; problem: RoomProblem; detail?: string }

export interface RoomOptions {
  onEvent: (e: RoomEvent) => void
  /** Resolves with what we send as our video (real camera or a drawn stand-in). */
  getLocalStream: () => Promise<MediaStream>
  /** Host only: whether a new partner may enter right now (e.g. not mid-shoot). */
  canAccept?: () => boolean
}

export interface Room {
  readonly side: Side
  readonly code: string
  send: (msg: BoothMessage) => void
  /** host clock − local clock, in ms. Always 0 on the host. */
  clockOffset: () => number
  replaceOutgoingStream: (stream: MediaStream) => void
  close: () => void
}

const HEARTBEAT_MS = 2000
const PARTNER_TIMEOUT_MS = 10000
const JOIN_TIMEOUT_MS = 20000

const BROKER_ERRORS = new Set(['network', 'server-error', 'socket-error', 'socket-closed', 'ssl-unavailable'])

function makePeer(id?: string): Peer {
  const opts = { debug: 1 as const }
  return id ? new Peer(id, opts) : new Peer(opts)
}

export function createRoom(side: Side, code: string, opts: RoomOptions): Room {
  const emit = opts.onEvent
  let destroyed = false
  let conn: DataConnection | null = null
  let call: MediaConnection | null = null
  let paired = false
  let lastSeen = 0
  let heartbeat: number | undefined
  let joinTimer: number | undefined
  let bestRtt = Infinity
  let offset = 0
  let leftEmitted = false

  if (typeof RTCPeerConnection === 'undefined') {
    queueMicrotask(() => emit({ kind: 'problem', problem: 'unsupported' }))
  }

  const peer = side === 'host' ? makePeer(peerIdFor(code)) : makePeer()

  function send(msg: BoothMessage) {
    if (conn?.open) {
      try {
        conn.send(msg)
      } catch (err) {
        console.warn('[room] send failed', err)
      }
    }
  }

  function partnerLeft() {
    if (!paired || leftEmitted) return
    leftEmitted = true
    paired = false
    window.clearInterval(heartbeat)
    call?.close()
    call = null
    conn?.close()
    conn = null
    emit({ kind: 'partner-left' })
  }

  function wireCall(c: MediaConnection) {
    call = c
    c.on('stream', (stream) => emit({ kind: 'partner-stream', stream }))
    c.on('error', (err) => console.warn('[room] media error', err))
  }

  function wireData(c: DataConnection) {
    conn = c
    leftEmitted = false
    c.on('open', () => {
      if (destroyed) return
      paired = true
      lastSeen = Date.now()
      window.clearTimeout(joinTimer)
      emit({ kind: 'partner-joined' })
      // Heartbeat doubles as clock sync: the guest learns host time from pongs.
      const ping = () => send({ type: 'ping', t0: Date.now() })
      ping()
      window.setTimeout(ping, 250)
      window.setTimeout(ping, 600)
      heartbeat = window.setInterval(() => {
        if (Date.now() - lastSeen > PARTNER_TIMEOUT_MS) partnerLeft()
        else ping()
      }, HEARTBEAT_MS)
      // The guest knows the host's ID, so the guest places the video call.
      if (side === 'guest') {
        opts
          .getLocalStream()
          .then((stream) => {
            if (!destroyed && paired) wireCall(peer.call(peerIdFor(code), stream))
          })
          .catch((err) => console.warn('[room] no local stream for call', err))
      }
    })
    c.on('data', (raw) => {
      lastSeen = Date.now()
      const msg = parseMessage(raw)
      if (!msg) return
      if (msg.type === 'ping') {
        send({ type: 'pong', t0: msg.t0, t1: Date.now() })
        return
      }
      if (msg.type === 'pong') {
        const t2 = Date.now()
        const rtt = t2 - msg.t0
        if (side === 'guest' && rtt <= bestRtt) {
          bestRtt = rtt
          offset = msg.t1 - (msg.t0 + t2) / 2
        }
        return
      }
      if (msg.type === 'room-full') {
        emit({ kind: 'problem', problem: 'room-full' })
        return
      }
      if (msg.type === 'leave') {
        partnerLeft()
        return
      }
      emit({ kind: 'message', msg })
    })
    c.on('close', partnerLeft)
    c.on('error', (err) => console.warn('[room] data error', err))
    c.on('iceStateChanged', (state) => {
      if (state === 'failed' || state === 'closed') partnerLeft()
    })
  }

  function turnAway(c: DataConnection) {
    c.on('open', () => {
      c.send({ type: 'room-full' } satisfies BoothMessage)
      window.setTimeout(() => c.close(), 800)
    })
  }

  peer.on('open', () => {
    if (destroyed) return
    if (side === 'host') {
      emit({ kind: 'registered' })
    } else {
      wireData(peer.connect(peerIdFor(code), { reliable: true }))
      joinTimer = window.setTimeout(() => {
        if (!paired && !destroyed) emit({ kind: 'problem', problem: 'connection-failed', detail: 'timeout' })
      }, JOIN_TIMEOUT_MS)
    }
  })

  peer.on('connection', (c) => {
    // Hard cap of two: once paired (or mid-shoot), everyone else is turned away.
    if (paired || (opts.canAccept && !opts.canAccept())) {
      turnAway(c)
      return
    }
    wireData(c)
  })

  peer.on('call', (c) => {
    if (!conn || c.peer !== conn.peer) {
      c.close()
      return
    }
    opts
      .getLocalStream()
      .then((stream) => {
        if (destroyed) return
        c.answer(stream)
        wireCall(c)
      })
      .catch((err) => console.warn('[room] no local stream to answer with', err))
  })

  peer.on('disconnected', () => {
    // Lost the broker. Existing peer-to-peer links keep working; the host
    // reconnects so a partner can still find (or re-find) the room.
    if (!destroyed && side === 'host') window.setTimeout(() => !destroyed && peer.reconnect(), 1500)
  })

  peer.on('error', (err) => {
    if (destroyed) return
    const type = err.type as string
    console.warn('[room] peer error', type, err.message)
    if (type === 'unavailable-id') emit({ kind: 'problem', problem: 'code-taken' })
    else if (type === 'peer-unavailable') emit({ kind: 'problem', problem: 'bad-code' })
    else if (type === 'browser-incompatible') emit({ kind: 'problem', problem: 'unsupported' })
    else if (paired) return // broker hiccups don't matter once we're connected
    else if (BROKER_ERRORS.has(type)) emit({ kind: 'problem', problem: 'broker-down', detail: type })
    else emit({ kind: 'problem', problem: 'connection-failed', detail: type })
  })

  return {
    side,
    code,
    send,
    clockOffset: () => (side === 'host' ? 0 : offset),
    replaceOutgoingStream: (stream) => {
      const track = stream.getVideoTracks()[0]
      const sender = call?.peerConnection?.getSenders().find((s) => s.track?.kind === 'video')
      if (track && sender) sender.replaceTrack(track).catch((err) => console.warn('[room] replaceTrack failed', err))
    },
    close: () => {
      if (destroyed) return
      send({ type: 'leave' })
      destroyed = true
      window.clearInterval(heartbeat)
      window.clearTimeout(joinTimer)
      // Give the leave message a moment to go out before tearing down.
      window.setTimeout(() => {
        call?.close()
        conn?.close()
        peer.destroy()
      }, 150)
    },
  }
}
