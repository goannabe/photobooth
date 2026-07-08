import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import { ensureSchema } from './db.js'
import { authRouter } from './routes/auth.js'
import { photosRouter } from './routes/photos.js'

const app = express()
app.use(cors())
app.use(express.json())

app.get('/health', (_req, res) => res.json({ status: 'ok' }))
app.use('/auth', authRouter)
app.use('/photos', photosRouter)

const port = process.env.PORT ?? 4000

ensureSchema()
  .then(() => {
    app.listen(port, () => console.log(`API listening on :${port}`))
  })
  .catch((err) => {
    console.error('Failed to initialize database schema', err)
    process.exit(1)
  })
