import { Hono } from 'hono'
import { cors } from 'hono/cors'
import { jwt } from 'hono/jwt'
import { authRoutes } from './routes/auth'
import { chatRoutes } from './routes/chat'
import { adminRoutes } from './routes/admin'
import { rateLimitMiddleware } from './middleware/rateLimit'

const app = new Hono()

app.use('/*', cors({
  origin: ['http://localhost:5173', 'https://ai-chat.pages.dev'],
  credentials: true,
}))

app.route('/api/auth', authRoutes)

app.use('/api/*', jwt({ secret: c => c.env.JWT_SECRET }))
app.use('/api/chats/*', rateLimitMiddleware)
app.route('/api/chats', chatRoutes)
app.route('/api/admin', adminRoutes)

app.get('/api/health', (c) => c.json({ status: 'ok' }))

app.onError((err, c) => {
  console.error(err)
  return c.json({ error: err.message || 'Internal error' }, 500)
})

export default app
