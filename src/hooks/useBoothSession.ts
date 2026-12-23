// The booth's session state machine (SPEC §8) plus the wiring between it,
// the room (PeerJS) and the camera. One reducer, refs for live objects.

import { useCallback, useEffect, useReducer, useRef, useState } from 'react'
import { PHOTO_ASPECT } from '../booth/capture'
import { makeStamp } from '../booth/compose'
import { DEFAULT_FRAME_ID } from '../booth/frames'
import {
  type BoothMessage,
  type BoothSettings,
  type CheerKind,
  emptyShots,
  type FrameShots,
  isFrameComplete,
  nextMissingFrame,
  poserOf,
  type Side,
  type Sticker,
} from '../booth/messages'
import { createRoom, type Room, type RoomEvent, type RoomProblem } from '../booth/room'
import { generateRoomCode, normaliseRoomCode } from '../booth/roomCode'
import type { Camera } from './useCamera'

export type Screen = 'entrance' | 'gate' | 'lobby' | 'shoot' | 'print' | 'problem'
export type Role = 'host' | 'guest' | 'solo'
export type LinkState = 'none' | 'registering' | 'waiting' | 'joining' | 'connected' | 'gone'
export type Problem = Exclude<RoomProblem, 'code-taken'> | 'host-left'

export interface Countdown {
  frame: number
  startsAt: number // local clock, ms
}

export interface Cheer {
  id: number
  kind: CheerKind
  mine: boolean
}

export interface SessionState {
  screen: Screen
  role: Role | null
  code: string | null
  link: LinkState
  problem: Problem | null
  settings: BoothSettings
  mirror: boolean
  partnerMirror: boolean
  ready: { me: boolean; partner: boolean }
  shots: FrameShots[]
  countdown: Countdown | null
  stamp: string
  caption: string
  stickers: Sticker[]
  partnerGone: boolean
  cheers: Cheer[]
  joinCode: string
}

export const COUNTDOWN_MS = 3000
const COUNTDOWN_LEAD_MS = 800
const ADMIRE_MS = 1600

const defaultSettings: BoothSettings = {
  colourMode: 'colour',
  frameId: DEFAULT_FRAME_ID,
  mode: 'turns',
  frameCount: 4,
  showText: true,
}

function initialState(): SessionState {
  const fromUrl = normaliseRoomCode(window.location.search) ?? ''
  return {
    screen: 'entrance',
    role: null,
    code: null,
    link: 'none',
    problem: null,
    settings: defaultSettings,
    mirror: true,
    partnerMirror: true,
    ready: { me: false, partner: false },
    shots: emptyShots(defaultSettings.frameCount),
    countdown: null,
    stamp: makeStamp(),
    caption: '',
    stickers: [],
    partnerGone: false,
    cheers: [],
    joinCode: fromUrl,
  }
}

type Action =
  | { type: 'enter' }
  | { type: 'to-entrance' }
  | { type: 'open-room'; role: Role; code: string | null }
  | { type: 'link'; link: LinkState }
  | { type: 'problem'; problem: Problem }
  | { type: 'partner-joined' }
  | { type: 'partner-left' }
  | { type: 'settings'; settings: BoothSettings }
  | { type: 'mirror'; mirror: boolean }
  | { type: 'partner-mirror'; mirror: boolean }
  | { type: 'ready'; who: 'me' | 'partner'; ready: boolean }
  | { type: 'begin-shoot'; stamp: string }
  | { type: 'countdown'; countdown: Countdown; stamp: string }
  | { type: 'shot'; frame: number; side: Side; image: string }
  | { type: 'to-print' }
  | { type: 'retake-frame'; frame: number }
  | { type: 'retake-all' }
  | { type: 'caption'; text: string }
  | { type: 'stickers'; stickers: Sticker[] }
  | { type: 'cheer'; cheer: Cheer }
  | { type: 'cheer-done'; id: number }
  | { type: 'view-partial' }
  | { type: 'back-to-lobby' }
  | { type: 'reset' }

function reducer(s: SessionState, a: Action): SessionState {
  switch (a.type) {
    case 'enter':
      return { ...s, screen: 'gate', problem: null }
    case 'to-entrance':
      return { ...s, screen: 'entrance' }
    case 'open-room':
      return {
        ...initialState(),
        screen: 'lobby',
        role: a.role,
        code: a.code,
        link: a.role === 'solo' ? 'connected' : a.role === 'host' ? 'registering' : 'joining',
        // Solo: one person poses every photo, so side-by-side mode doesn't apply.
        settings: a.role === 'solo' ? { ...s.settings, mode: 'turns' } : s.settings,
        shots: emptyShots(s.settings.frameCount),
        mirror: s.mirror,
        ready: { me: false, partner: a.role === 'solo' },
        joinCode: s.joinCode,
      }
    case 'link':
      return { ...s, link: a.link }
    case 'problem':
      return { ...s, screen: 'problem', problem: a.problem, countdown: null }
    case 'partner-joined':
      return { ...s, link: 'connected', partnerGone: false, ready: { me: false, partner: false } }
    case 'partner-left':
      if (s.screen === 'lobby') {
        if (s.role === 'host') return { ...s, link: 'waiting', ready: { me: false, partner: false } }
        return { ...s, screen: 'problem', problem: 'host-left', link: 'gone' }
      }
      if (s.screen === 'shoot' || s.screen === 'print') return { ...s, partnerGone: true, link: 'gone', countdown: null }
      return { ...s, link: 'gone' }
    case 'settings': {
      // Frame count can only change during setup, when there are no photos to lose.
      const resize = a.settings.frameCount !== s.shots.length && (s.screen === 'lobby' || s.screen === 'gate')
      const settings: BoothSettings = s.role === 'solo' ? { ...a.settings, mode: 'turns' } : a.settings
      return { ...s, settings, shots: resize ? emptyShots(a.settings.frameCount) : s.shots }
    }
    case 'mirror':
      return { ...s, mirror: a.mirror }
    case 'partner-mirror':
      return { ...s, partnerMirror: a.mirror }
    case 'ready':
      return { ...s, ready: { ...s.ready, [a.who]: a.ready } }
    case 'begin-shoot':
      return {
        ...s,
        screen: 'shoot',
        shots: emptyShots(s.settings.frameCount),
        countdown: null,
        stamp: a.stamp,
        stickers: [],
        ready: { me: false, partner: s.role === 'solo' },
      }
    case 'countdown': {
      const fresh = s.screen === 'lobby'
      return {
        ...s,
        screen: 'shoot',
        shots: fresh ? emptyShots(s.settings.frameCount) : s.shots,
        stickers: fresh ? [] : s.stickers,
        ready: fresh ? { me: false, partner: s.role === 'solo' } : s.ready,
        countdown: a.countdown,
        stamp: a.stamp,
      }
    }
    case 'shot': {
      if (a.frame >= s.shots.length) return s
      const shots = s.shots.map((f, i) => (i === a.frame ? { ...f, [a.side]: a.image } : f))
      return { ...s, shots }
    }
    case 'to-print':
      return { ...s, screen: 'print', countdown: null }
    case 'retake-frame': {
      const shots = s.shots.map((f, i) => (i === a.frame ? {} : f))
      return { ...s, shots, screen: 'shoot', countdown: null }
    }
    case 'retake-all':
      return {
        ...s,
        shots: emptyShots(s.settings.frameCount),
        stickers: [],
        countdown: null,
        screen: 'lobby',
        ready: { me: false, partner: s.role === 'solo' },
      }
    case 'caption':
      return { ...s, caption: a.text }
    case 'stickers':
      return { ...s, stickers: a.stickers }
    case 'cheer':
      return { ...s, cheers: [...s.cheers.slice(-14), a.cheer] }
    case 'cheer-done':
      return { ...s, cheers: s.cheers.filter((c) => c.id !== a.id) }
    case 'view-partial':
      return { ...s, screen: 'print', countdown: null }
    case 'back-to-lobby':
      return {
        ...s,
        screen: 'lobby',
        link: 'waiting',
        partnerGone: false,
        shots: emptyShots(s.settings.frameCount),
        stickers: [],
        countdown: null,
        ready: { me: false, partner: false },
      }
    case 'reset':
      return { ...initialState(), screen: 'gate', settings: s.settings, mirror: s.mirror, joinCode: '' }
  }
}

/** Which side am I in the strip? Solo plays the host and poses every frame. */
const mySide = (role: Role | null): Side => (role === 'guest' ? 'guest' : 'host')

export function frameNeedsMe(frame: number, mode: BoothSettings['mode'], role: Role | null) {
  return role === 'solo' || mode === 'together' || poserOf(frame) === mySide(role)
}

export function useBoothSession(camera: Camera) {
  const [state, dispatch] = useReducer(reducer, undefined, initialState)
  const [partnerStream, setPartnerStream] = useState<MediaStream | null>(null)

  const stateRef = useRef(state)
  stateRef.current = state
  const roomRef = useRef<Room | null>(null)
  const capturedRef = useRef(new Set<string>())
  const cheerId = useRef(0)
  const cameraRef = useRef(camera)
  cameraRef.current = camera

  const send = useCallback((msg: BoothMessage) => roomRef.current?.send(msg), [])

  const addCheer = useCallback((kind: CheerKind, mine: boolean) => {
    dispatch({ type: 'cheer', cheer: { id: ++cheerId.current, kind, mine } })
  }, [])

  // ---- room wiring -------------------------------------------------------

  const handleMessage = useCallback(
    (msg: BoothMessage) => {
      const room = roomRef.current
      const partner: Side = room?.side === 'host' ? 'guest' : 'host'
      switch (msg.type) {
        case 'hello':
          dispatch({ type: 'partner-mirror', mirror: msg.mirror })
          // The host's setup wins when two people meet.
          if (room?.side === 'guest' && msg.settings) dispatch({ type: 'settings', settings: msg.settings })
          break
        case 'settings':
          dispatch({ type: 'settings', settings: msg.settings })
          break
        case 'ready':
          dispatch({ type: 'ready', who: 'partner', ready: msg.ready })
          break
        case 'mirror':
          dispatch({ type: 'partner-mirror', mirror: msg.mirror })
          break
        case 'countdown-start':
          if (room?.side !== 'guest') break // only the host referees the shoot
          dispatch({
            type: 'countdown',
            countdown: { frame: msg.frame, startsAt: msg.startsAt - room.clockOffset() },
            stamp: msg.stamp,
          })
          break
        case 'shot':
          dispatch({ type: 'shot', frame: msg.frame, side: partner, image: msg.image })
          break
        case 'retake-frame':
          dispatch({ type: 'retake-frame', frame: msg.frame })
          break
        case 'retake-all':
          dispatch({ type: 'retake-all' })
          break
        case 'caption':
          dispatch({ type: 'caption', text: msg.text })
          break
        case 'stickers':
          dispatch({ type: 'stickers', stickers: msg.stickers })
          break
        case 'cheer':
          addCheer(msg.kind, false)
          break
      }
    },
    [addCheer],
  )

  const openRoom = useCallback(
    (side: Side, code: string, attempt = 0) => {
      const room = createRoom(side, code, {
        getLocalStream: () => cameraRef.current.whenStream(),
        canAccept: () => stateRef.current.screen === 'lobby' && !stateRef.current.partnerGone,
        onEvent: (e: RoomEvent) => {
          if (roomRef.current !== room) return // stale room
          switch (e.kind) {
            case 'registered':
              dispatch({ type: 'link', link: 'waiting' })
              break
            case 'partner-joined': {
              dispatch({ type: 'partner-joined' })
              const s = stateRef.current
              room.send({ type: 'hello', mirror: s.mirror, settings: side === 'host' ? s.settings : undefined })
              break
            }
            case 'partner-stream':
              setPartnerStream(e.stream)
              break
            case 'message':
              handleMessage(e.msg)
              break
            case 'partner-left':
              setPartnerStream(null)
              dispatch({ type: 'partner-left' })
              break
            case 'problem':
              if (e.problem === 'code-taken' && side === 'host' && attempt < 3) {
                room.close()
                const fresh = generateRoomCode()
                dispatch({ type: 'open-room', role: 'host', code: fresh })
                openRoom('host', fresh, attempt + 1)
                break
              }
              room.close()
              roomRef.current = null
              dispatch({ type: 'problem', problem: e.problem === 'code-taken' ? 'broker-down' : e.problem })
              break
          }
        },
      })
      roomRef.current = room
    },
    [handleMessage],
  )

  const closeEverything = useCallback(() => {
    roomRef.current?.close()
    roomRef.current = null
    setPartnerStream(null)
    capturedRef.current.clear()
  }, [])

  useEffect(() => {
    const onHide = () => roomRef.current?.close()
    window.addEventListener('pagehide', onHide)
    return () => {
      window.removeEventListener('pagehide', onHide)
      closeEverything()
    }
  }, [closeEverything])

  // If the camera comes alive (or falls back) after the call started, swap the track.
  useEffect(() => {
    if (camera.stream) roomRef.current?.replaceOutgoingStream(camera.stream)
  }, [camera.stream])

  const { setMirrored } = camera
  useEffect(() => setMirrored(state.mirror), [setMirrored, state.mirror])

  // ---- host referee: start the shoot, run countdowns frame by frame ------

  const isReferee = state.role === 'host' || state.role === 'solo'

  useEffect(() => {
    if (!isReferee || state.screen !== 'lobby' || state.link !== 'connected') return
    if (state.ready.me && state.ready.partner) dispatch({ type: 'begin-shoot', stamp: makeStamp() })
  }, [isReferee, state.screen, state.link, state.ready.me, state.ready.partner])

  useEffect(() => {
    const { countdown, shots, settings } = state
    if (!isReferee || state.screen !== 'shoot' || state.partnerGone) return
    if (countdown && !isFrameComplete(shots[countdown.frame], settings.mode)) return // frame in progress
    const next = nextMissingFrame(shots, settings.mode)
    if (next === -1) return
    const t = window.setTimeout(
      () => {
        const startsAt = Date.now() + COUNTDOWN_LEAD_MS
        const stamp = stateRef.current.stamp
        dispatch({ type: 'countdown', countdown: { frame: next, startsAt }, stamp })
        send({ type: 'countdown-start', frame: next, startsAt, stamp })
      },
      countdown ? ADMIRE_MS : 400,
    )
    return () => window.clearTimeout(t)
    // Deliberately not depending on the whole state: cheers etc. must not reset this timer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReferee, state.screen, state.partnerGone, state.countdown, state.shots, state.settings, send])

  // ---- capture: whoever is posing grabs their own still at the shared moment

  useEffect(() => {
    const cd = state.countdown
    if (!cd || state.screen !== 'shoot' || state.partnerGone) return
    const { mode } = state.settings
    const me = mySide(state.role)
    if (!frameNeedsMe(cd.frame, mode, state.role) || state.shots[cd.frame][me]) return

    const key = `${cd.frame}@${cd.startsAt}`
    if (capturedRef.current.has(key)) return
    const aspect = PHOTO_ASPECT
    const t = window.setTimeout(() => {
      if (capturedRef.current.has(key)) return
      capturedRef.current.add(key)
      try {
        const image = cameraRef.current.captureStill(aspect, stateRef.current.mirror)
        dispatch({ type: 'shot', frame: cd.frame, side: me, image })
        if (stateRef.current.role !== 'solo') send({ type: 'shot', frame: cd.frame, image })
      } catch (err) {
        console.error('[capture]', err)
      }
    }, Math.max(0, cd.startsAt + COUNTDOWN_MS - Date.now()))
    return () => window.clearTimeout(t)
  }, [state.countdown, state.screen, state.partnerGone, state.settings, state.role, state.shots, send])

  // ---- when every frame is in, both sides move to the print moment ------

  useEffect(() => {
    if (state.screen !== 'shoot') return
    if (nextMissingFrame(state.shots, state.settings.mode) !== -1) return
    const t = window.setTimeout(() => dispatch({ type: 'to-print' }), ADMIRE_MS)
    return () => window.clearTimeout(t)
  }, [state.screen, state.shots, state.settings.mode])

  // ---- actions -----------------------------------------------------------

  const actions = {
    enter: () => dispatch({ type: 'enter' }),
    toEntrance: () => dispatch({ type: 'to-entrance' }),

    createRoom: () => {
      closeEverything()
      camera.start()
      const code = generateRoomCode()
      dispatch({ type: 'open-room', role: 'host', code })
      openRoom('host', code)
    },

    joinRoom: (input: string): boolean => {
      const code = normaliseRoomCode(input)
      if (!code) return false
      closeEverything()
      camera.start()
      dispatch({ type: 'open-room', role: 'guest', code })
      openRoom('guest', code)
      return true
    },

    startSolo: () => {
      closeEverything()
      camera.start()
      dispatch({ type: 'open-room', role: 'solo', code: null })
    },

    updateSettings: (patch: Partial<BoothSettings>) => {
      const settings = { ...stateRef.current.settings, ...patch }
      dispatch({ type: 'settings', settings })
      send({ type: 'settings', settings })
    },

    setMirror: (mirror: boolean) => {
      dispatch({ type: 'mirror', mirror })
      send({ type: 'mirror', mirror })
    },

    setReady: (ready: boolean) => {
      dispatch({ type: 'ready', who: 'me', ready })
      send({ type: 'ready', ready })
    },

    cheer: (kind: CheerKind) => {
      addCheer(kind, true)
      send({ type: 'cheer', kind })
    },
    cheerDone: (id: number) => dispatch({ type: 'cheer-done', id }),

    retakeFrame: (frame: number) => {
      if (frame < 0 || frame >= stateRef.current.shots.length) return
      dispatch({ type: 'retake-frame', frame })
      send({ type: 'retake-frame', frame })
    },

    retakeAll: () => {
      dispatch({ type: 'retake-all' })
      send({ type: 'retake-all' })
    },

    setCaption: (text: string) => {
      dispatch({ type: 'caption', text })
      send({ type: 'caption', text })
    },

    setStickers: (stickers: Sticker[]) => {
      dispatch({ type: 'stickers', stickers })
      send({ type: 'stickers', stickers })
    },

    viewPartial: () => dispatch({ type: 'view-partial' }),

    backToLobby: () => {
      capturedRef.current.clear()
      dispatch({ type: 'back-to-lobby' })
    },

    leave: () => {
      closeEverything()
      camera.stop()
      dispatch({ type: 'reset' })
    },
  }

  return { state, partnerStream, actions }
}

export type BoothSession = ReturnType<typeof useBoothSession>
