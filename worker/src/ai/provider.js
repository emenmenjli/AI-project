export async function streamAIResponse(messages, env) {
  const apiKey = env.AI_API_KEY
  const model = env.AI_MODEL || 'gpt-3.5-turbo'
  const baseUrl = env.AI_BASE_URL || 'https://api.openai.com/v1'

  const body = {
    model,
    messages: messages.map(m => ({ role: m.role, content: m.content })),
    stream: true,
  }

  const response = await fetch(`${baseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  })

  if (!response.ok) {
    const err = await response.text()
    throw new Error(`AI API error ${response.status}: ${err}`)
  }

  return response.body
}
