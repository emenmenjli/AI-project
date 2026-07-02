import { Hono } from 'hono'

export const adminRoutes = new Hono()

adminRoutes.use('/*', async (c, next) => {
  const payload = c.get('jwtPayload')
  if (payload.role !== 'admin') {
    return c.json({ error: 'Forbidden' }, 403)
  }
  await next()
})

adminRoutes.get('/users', async (c) => {
  const { results } = await c.env.DB.prepare(
    'SELECT id, email, name, role, tier, created_at FROM users ORDER BY created_at DESC'
  ).all()
  return c.json({ users: results })
})

adminRoutes.get('/chats', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT c.id, c.title, c.user_id, u.email, c.created_at, c.updated_at,
            (SELECT COUNT(*) FROM messages WHERE chat_id = c.id) as msg_count
     FROM chats c JOIN users u ON c.user_id = u.id
     ORDER BY c.updated_at DESC LIMIT 100`
  ).all()
  return c.json({ chats: results })
})

adminRoutes.get('/stats', async (c) => {
  const [userCount, chatCount, msgCount, todayUsage] = await Promise.all([
    c.env.DB.prepare('SELECT COUNT(*) as count FROM users').first(),
    c.env.DB.prepare('SELECT COUNT(*) as count FROM chats').first(),
    c.env.DB.prepare('SELECT COUNT(*) as count FROM messages').first(),
    c.env.DB.prepare(
      `SELECT SUM(count) as total FROM usage WHERE date = date('now')`
    ).first(),
  ])
  return c.json({
    users: userCount.count,
    chats: chatCount.count,
    messages: msgCount.count,
    todayRequests: todayUsage.total || 0,
  })
})
