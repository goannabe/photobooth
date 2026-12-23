// Finds one face per camera with MediaPipe, entirely in this browser. The
// library, its wasm and the model are all served from our own site and only
// fetched when somebody first dresses up.
//
// @mediapipe/tasks-vision is pinned to an exact version on purpose: 1.5.0
// (current at the time) sends usage metrics to Google, which this booth avoids.

import wasmLoaderPath from '@mediapipe/tasks-vision/vision_wasm_internal.js?url'
import wasmBinaryPath from '@mediapipe/tasks-vision/vision_wasm_internal.wasm?url'

export interface Point {
  x: number
  y: number
}

/** The few landmarks we draw with, as 0–1 fractions of the picture. */
export type FacePoints = Point[]

export interface FaceReading {
  points: FacePoints
  smile: number // 0–1
  jaw: number // 0–1, open
  pucker: number // 0–1
  scrunch: number // 0–1, brows down or nose wrinkled
  brows: number // 0–1, raised
  blink: [number, number] // 0–1 shut, in the order of AT.eyes
}

export interface FaceTracker {
  read: (picture: HTMLCanvasElement, now: number) => FaceReading | null
  close: () => void
}

const RIGHT_LID = [33, 246, 161, 160, 159, 158, 157, 173, 133]
const LEFT_LID = [362, 398, 384, 385, 386, 387, 388, 466, 263]
const RIGHT_LOWER = [33, 7, 163, 144, 145, 153, 154, 155, 133]
const LEFT_LOWER = [362, 382, 381, 380, 374, 373, 390, 249, 263]

// Landmark numbers we keep, in the order FacePoints stores them.
const KEEP = [10, 152, 234, 454, 4, 50, 280, ...RIGHT_LID, ...RIGHT_LOWER, ...LEFT_LID, ...LEFT_LOWER, 468, 473, 0]

/** Where each named feature sits inside FacePoints. Left/right are as seen in the raw picture. */
export const AT = {
  brow: 0,
  chin: 1,
  sideL: 2,
  sideR: 3,
  nose: 4,
  cheekL: 5,
  cheekR: 6,
  eyes: [
    { upper: 7, lower: 16 },
    { upper: 25, lower: 34 },
  ],
  lidPoints: 9,
  iris: [43, 44], // centres, in the order of `eyes`
  lipTop: 45,
} as const

export async function createFaceTracker(): Promise<FaceTracker> {
  const { FaceLandmarker } = await import('@mediapipe/tasks-vision')
  const make = (delegate: 'GPU' | 'CPU') =>
    FaceLandmarker.createFromOptions(
      { wasmLoaderPath, wasmBinaryPath },
      {
        baseOptions: { modelAssetPath: `${import.meta.env.BASE_URL}models/face_landmarker.task`, delegate },
        runningMode: 'VIDEO',
        numFaces: 1,
        outputFaceBlendshapes: true,
      },
    )
  const landmarker = await make('GPU').catch((err) => {
    console.info('[face] no GPU tracking, using the CPU', err)
    return make('CPU')
  })

  return {
    read: (picture, now) => {
      const result = landmarker.detectForVideo(picture, now)
      const face = result.faceLandmarks[0]
      if (!face) return null
      const score = (name: string) => result.faceBlendshapes[0]?.categories.find((c) => c.categoryName === name)?.score ?? 0
      return {
        points: KEEP.map((i) => ({ x: face[i].x, y: face[i].y })),
        smile: (score('mouthSmileLeft') + score('mouthSmileRight')) / 2,
        jaw: score('jawOpen'),
        pucker: score('mouthPucker'),
        // A wrinkled nose scores much lower than a frown, so it counts for more.
        scrunch: Math.max(
          (score('browDownLeft') + score('browDownRight')) / 2,
          Math.min(1, score('noseSneerLeft') + score('noseSneerRight')),
        ),
        brows: score('browInnerUp'),
        // MediaPipe names sides from the person's own point of view, and AT.eyes[0]
        // (landmark 33, left in the unmirrored picture) is their right eye.
        // Mirroring happens after drawing, so nothing here needs to know about it.
        blink: [score('eyeBlinkRight'), score('eyeBlinkLeft')],
      }
    },
    close: () => landmarker.close(),
  }
}
