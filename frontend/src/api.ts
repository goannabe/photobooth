const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:4000'

function authHeaders(): Record<string, string> {
  const token = localStorage.getItem('token')
  return token ? { Authorization: `Bearer ${token}` } : {}
}

async function handle<T>(res: Response): Promise<T> {
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error ?? `Request failed: ${res.status}`)
  }
  return res.json()
}

export interface AuthResponse {
  token: string
}

export interface Photo {
  id: string
  stripId: string
  r2Key: string
  url: string
  orderIndex: number
  createdAt: string
}

export interface PhotoStripSummary {
  id: string
  createdAt: string
  photos: Photo[]
}

export const api = {
  async signup(email: string, password: string) {
    const res = await fetch(`${API_URL}/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    return handle<AuthResponse>(res)
  },

  async login(email: string, password: string) {
    const res = await fetch(`${API_URL}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    })
    return handle<AuthResponse>(res)
  },

  async uploadStrip(photos: Blob[], strip: Blob) {
    const form = new FormData()
    photos.forEach((blob, i) => form.append('photos', blob, `photo-${i}.jpg`))
    form.append('strip', strip, 'strip.jpg')
    const res = await fetch(`${API_URL}/photos`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    })
    return handle<PhotoStripSummary>(res)
  },

  async listStrips() {
    const res = await fetch(`${API_URL}/photos`, { headers: authHeaders() })
    return handle<PhotoStripSummary[]>(res)
  },

  async reorder(stripId: string, orderedPhotoIds: string[]) {
    const res = await fetch(`${API_URL}/photos/order`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...authHeaders() },
      body: JSON.stringify({ stripId, orderedPhotoIds }),
    })
    return handle<PhotoStripSummary>(res)
  },
}
