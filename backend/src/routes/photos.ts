import { Router } from 'express'
import multer from 'multer'
import { pool } from '../db.js'
import { uploadImage, getSignedImageUrl } from '../storage.js'
import { requireAuth, type AuthedRequest } from '../middleware/auth.js'

export const photosRouter = Router()
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024 } })

photosRouter.use(requireAuth)

interface PhotoRow {
  id: string
  strip_id: string
  r2_key: string
  order_index: number
  created_at: string
}

interface StripRow {
  id: string
  created_at: string
}

async function serializeStrip(strip: StripRow, userId: string) {
  const photosResult = await pool.query<PhotoRow>(
    'SELECT id, strip_id, r2_key, order_index, created_at FROM photos WHERE strip_id = $1 AND user_id = $2 ORDER BY order_index ASC',
    [strip.id, userId],
  )
  const photos = await Promise.all(
    photosResult.rows.map(async (row) => ({
      id: row.id,
      stripId: row.strip_id,
      r2Key: row.r2_key,
      orderIndex: row.order_index,
      createdAt: row.created_at,
      url: await getSignedImageUrl(row.r2_key),
    })),
  )
  return { id: strip.id, createdAt: strip.created_at, photos }
}

photosRouter.post('/', upload.fields([{ name: 'photos', maxCount: 4 }, { name: 'strip', maxCount: 1 }]), async (req: AuthedRequest, res) => {
  const files = req.files as { photos?: Express.Multer.File[]; strip?: Express.Multer.File[] } | undefined
  const shots = files?.photos ?? []
  if (shots.length !== 4) {
    res.status(400).json({ error: 'Exactly 4 photos are required per strip' })
    return
  }

  const userId = req.userId!
  const stripResult = await pool.query<{ id: string; created_at: string }>(
    'INSERT INTO photo_strips (user_id) VALUES ($1) RETURNING id, created_at',
    [userId],
  )
  const strip = stripResult.rows[0]

  for (let i = 0; i < shots.length; i++) {
    const key = await uploadImage(shots[i].buffer, shots[i].mimetype, `users/${userId}/strips/${strip.id}`)
    await pool.query(
      'INSERT INTO photos (strip_id, user_id, r2_key, order_index) VALUES ($1, $2, $3, $4)',
      [strip.id, userId, key, i],
    )
  }

  res.status(201).json(await serializeStrip(strip, userId))
})

photosRouter.get('/', async (req: AuthedRequest, res) => {
  const userId = req.userId!
  const stripsResult = await pool.query<StripRow>(
    'SELECT id, created_at FROM photo_strips WHERE user_id = $1 ORDER BY created_at DESC',
    [userId],
  )
  const strips = await Promise.all(stripsResult.rows.map((strip) => serializeStrip(strip, userId)))
  res.json(strips)
})

photosRouter.patch('/order', async (req: AuthedRequest, res) => {
  const { stripId, orderedPhotoIds } = req.body ?? {}
  if (typeof stripId !== 'string' || !Array.isArray(orderedPhotoIds)) {
    res.status(400).json({ error: 'stripId and orderedPhotoIds are required' })
    return
  }

  const userId = req.userId!
  const stripCheck = await pool.query('SELECT id FROM photo_strips WHERE id = $1 AND user_id = $2', [stripId, userId])
  if (!stripCheck.rowCount) {
    res.status(404).json({ error: 'Strip not found' })
    return
  }

  await Promise.all(
    orderedPhotoIds.map((photoId: string, index: number) =>
      pool.query('UPDATE photos SET order_index = $1 WHERE id = $2 AND strip_id = $3 AND user_id = $4', [
        index,
        photoId,
        stripId,
        userId,
      ]),
    ),
  )

  const strip = (await pool.query<StripRow>('SELECT id, created_at FROM photo_strips WHERE id = $1', [stripId])).rows[0]
  res.json(await serializeStrip(strip, userId))
})
