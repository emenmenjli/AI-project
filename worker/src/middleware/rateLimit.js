export async function rateLimitMiddleware(c, next) {
  const userId = c.get('jwtPayload').sub
  const tier = c.get('jwtPayload').tier || 'free'
  const limit = tier === 'premium' ? Infinity : tier === 'pro' ? Infinity : parseInt(c.env.FREE_DAILY_LIMIT || 50)
  const today = new Date().toISOString().split('T')[0]

  const { results } = await c.env.DB.prepare(
    `SELECT count FROM usage WHERE user_id = ? AND date = ?`
  ).bind(userId, today).all()

  const currentCount = results.length > 0 ? results[0].count : 0

  if (currentCount >= limit) {
    return c.json({ error: 'Daily message limit reached. Upgrade to continue.' }, 429)
  }

  await next()

  if (c.res.status < 400) {
    await c.env.DB.prepare(
      `INSERT INTO usage (id, user_id, date, count) VALUES (?, ?, ?, 1)
       ON CONFLICT(user_id, date) DO UPDATE SET count = count + 1`
    ).bind(crypto.randomUUID(), userId, today).run()
  }
}
