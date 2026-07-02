import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { sign } from 'hono/jwt'
import { hashPassword, verifyPassword, generateId } from '../utils/crypto'

export const authRoutes = new Hono()

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(100),
  name: z.string().min(1).max(50).optional(),
})

authRoutes.post('/register', zValidator('json', registerSchema), async (c) => {
  const { email, password, name } = c.req.valid('json')

  const existing = await c.env.DB.prepare(
    'SELECT id FROM users WHERE email = ?'
  ).bind(email).first()

  if (existing) {
    return c.json({ error: 'Email already registered' }, 409)
  }

  const id = generateId()
  const passwordHash = await hashPassword(password)

  await c.env.DB.prepare(
    'INSERT INTO users (id, email, password_hash, name) VALUES (?, ?, ?, ?)'
  ).bind(id, email, passwordHash, name || email.split('@')[0]).run()

  const token = await sign({ sub: id, email, tier: 'free', role: 'user' }, c.env.JWT_SECRET)

  return c.json({ token, user: { id, email, name: name || email.split('@')[0], tier: 'free', role: 'user' } })
})

authRoutes.post('/login', zValidator('json', z.object({
  email: z.string().email(),
  password: z.string(),
})), async (c) => {
  const { email, password } = c.req.valid('json')

  const user = await c.env.DB.prepare(
    'SELECT * FROM users WHERE email = ?'
  ).bind(email).first()

  if (!user || !(await verifyPassword(password, user.password_hash))) {
    return c.json({ error: 'Invalid email or password' }, 401)
  }

  const token = await sign(
    { sub: user.id, email: user.email, tier: user.tier, role: user.role },
    c.env.JWT_SECRET
  )

  return c.json({ token, user: { id: user.id, email: user.email, name: user.name, tier: user.tier, role: user.role } })
})

authRoutes.get('/me', async (c) => {
  const payload = c.get('jwtPayload')
  const user = await c.env.DB.prepare(
    'SELECT id, email, name, role, tier, preferences, created_at FROM users WHERE id = ?'
  ).bind(payload.sub).first()

  if (!user) return c.json({ error: 'User not found' }, 404)
  return c.json({ user })
})
