import { Hono } from 'hono'
import { z } from 'zod'
import { zValidator } from '@hono/zod-validator'
import { streamAIResponse } from '../ai/provider'
import { generateId } from '../utils/crypto'

export const chatRoutes = new Hono()

// List chats
chatRoutes.get('/', async (c) => {
  const userId = c.get('jwtPayload').sub
  const { results } = await c.env.DB.prepare(
    `SELECT id, title, model, created_at, updated_at
     FROM chats WHERE user_id = ? ORDER BY updated_at DESC`
  ).bind(userId).all()
  return c.json({ chats: results })
})

// Create chat
chatRoutes.post('/', zValidator('json', z.object({
  title: z.string().max(200).optional(),
  system_prompt: z.string().optional(),
  model: z.string().optional(),
})), async (c) => {
  const userId = c.get('jwtPayload').sub
  const { title, system_prompt, model } = c.req.valid('json')
  const id = generateId()

  await c.env.DB.prepare(
    `INSERT INTO chats (id, user_id, title, system_prompt, model)
     VALUES (?, ?, ?, ?, ?)`
  ).bind(id, userId, title || 'New Chat', system_prompt || '', model || 'gpt-3.5-turbo').run()

  const chat = await c.env.DB.prepare('SELECT * FROM chats WHERE id = ?').bind(id).first()
  return c.json({ chat })
})

// Get chat with messages
chatRoutes.get('/:id', async (c) => {
  const userId = c.get('jwtPayload').sub
  const { id } = c.req.param()

  const chat = await c.env.DB.prepare(
    'SELECT * FROM chats WHERE id = ? AND user_id = ?'
  ).bind(id, userId).first()

  if (!chat) return c.json({ error: 'Chat not found' }, 404)

  const { results: messages } = await c.env.DB.prepare(
    'SELECT * FROM messages WHERE chat_id = ? ORDER BY created_at ASC'
  ).bind(id).all()

  return c.json({ chat, messages })
})

// Send message and stream response
chatRoutes.post('/:id/messages', zValidator('json', z.object({
  content: z.string().min(1).max(10000),
})), async (c) => {
  const userId = c.get('jwtPayload').sub
  const { id } = c.req.param()
  const { content } = c.req.valid('json')

  const chat = await c.env.DB.prepare(
    'SELECT * FROM chats WHERE id = ? AND user_id = ?'
  ).bind(id, userId).first()

  if (!chat) return c.json({ error: 'Chat not found' }, 404)

  // Save user message
  const userMsgId = generateId()
  await c.env.DB.prepare(
    'INSERT INTO messages (id, chat_id, role, content) VALUES (?, ?, ?, ?)'
  ).bind(userMsgId, id, 'user', content).run()

  // Update chat timestamp (and auto-title from first message)
  if (chat.title === 'New Chat') {
    const title = content.length > 50 ? content.slice(0, 47) + '...' : content
    await c.env.DB.prepare(
      'UPDATE chats SET updated_at = datetime(\'now\'), title = ? WHERE id = ?'
    ).bind(title, id).run()
  } else {
    await c.env.DB.prepare(
      'UPDATE chats SET updated_at = datetime(\'now\') WHERE id = ?'
    ).bind(id).run()
  }

  // Gather conversation history
  const { results: history } = await c.env.DB.prepare(
    'SELECT role, content FROM messages WHERE chat_id = ? ORDER BY created_at ASC'
  ).bind(id).all()

  const messages = []
  if (chat.system_prompt) messages.push({ role: 'system', content: chat.system_prompt })
  messages.push(...history)

  // Stream AI response
  const aiStream = await streamAIResponse(messages, c.env)

  // We'll save the full response and stream it simultaneously
  let fullResponse = ''

  const { readable, writable } = new TransformStream()
  const writer = writable.getWriter()
  const encoder = new TextEncoder()
  const decoder = new TextDecoder()

  ;(async () => {
    try {
      const reader = aiStream.getReader()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        const lines = chunk.split('\n').filter(l => l.startsWith('data: ') && !l.includes('[DONE]'))

        for (const line of lines) {
          try {
            const json = JSON.parse(line.slice(6))
            const text = json.choices?.[0]?.delta?.content || ''
            if (text) {
              fullResponse += text
              await writer.write(encoder.encode(text))
            }
          } catch {}
        }
      }
    } catch (err) {
      console.error('Stream error:', err)
    } finally {
      // Save the complete response
      if (fullResponse) {
        const aiMsgId = generateId()
        await c.env.DB.prepare(
          'INSERT INTO messages (id, chat_id, role, content) VALUES (?, ?, ?, ?)'
        ).bind(aiMsgId, id, 'assistant', fullResponse).run()
      }
      await writer.close()
    }
  })()

  return new Response(readable, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive',
    },
  })
})

// Delete chat
chatRoutes.delete('/:id', async (c) => {
  const userId = c.get('jwtPayload').sub
  const { id } = c.req.param()

  const chat = await c.env.DB.prepare(
    'SELECT id FROM chats WHERE id = ? AND user_id = ?'
  ).bind(id, userId).first()

  if (!chat) return c.json({ error: 'Chat not found' }, 404)

  await c.env.DB.prepare('DELETE FROM messages WHERE chat_id = ?').bind(id).run()
  await c.env.DB.prepare('DELETE FROM chats WHERE id = ?').bind(id).run()

  return c.json({ success: true })
})

// Rename chat
chatRoutes.patch('/:id', zValidator('json', z.object({
  title: z.string().min(1).max(200),
})), async (c) => {
  const userId = c.get('jwtPayload').sub
  const { id } = c.req.param()
  const { title } = c.req.valid('json')

  const chat = await c.env.DB.prepare(
    'SELECT id FROM chats WHERE id = ? AND user_id = ?'
  ).bind(id, userId).first()

  if (!chat) return c.json({ error: 'Chat not found' }, 404)

  await c.env.DB.prepare(
    'UPDATE chats SET title = ?, updated_at = datetime(\'now\') WHERE id = ?'
  ).bind(title, id).run()

  return c.json({ success: true })
})
