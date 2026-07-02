import { useState, useRef, useEffect } from 'react'
import { Send, Square } from 'lucide-react'

export function ChatInput({ onSend, disabled }) {
  const [input, setInput] = useState('')
  const textareaRef = useRef(null)

  useEffect(() => {
    if (!disabled && textareaRef.current) {
      textareaRef.current.focus()
    }
  }, [disabled])

  const handleSubmit = (e) => {
    e.preventDefault()
    if (!input.trim() || disabled) return
    onSend(input.trim())
    setInput('')
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault()
      handleSubmit(e)
    }
  }

  const adjustHeight = () => {
    const el = textareaRef.current
    if (el) {
      el.style.height = 'auto'
      el.style.height = Math.min(el.scrollHeight, 200) + 'px'
    }
  }

  return (
    <div className="border-t border-gray-200 dark:border-gray-700 bg-white dark:bg-gray-900">
      <form onSubmit={handleSubmit} className="max-w-3xl mx-auto p-4 flex gap-3 items-end">
        <div className="flex-1 relative">
          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => { setInput(e.target.value); adjustHeight() }}
            onKeyDown={handleKeyDown}
            placeholder="Type a message..."
            rows={1}
            disabled={disabled}
            className="input-field resize-none pr-12 min-h-[44px] max-h-[200px] py-3"
          />
        </div>
        <button
          type="submit"
          disabled={!input.trim() || disabled}
          className="btn-primary h-[44px] w-[44px] flex items-center justify-center flex-shrink-0"
        >
          {disabled ? <Square className="w-4 h-4" /> : <Send className="w-4 h-4" />}
        </button>
      </form>
      <p className="text-center text-[10px] text-gray-400 pb-2">
        AI responses may not always be accurate. Verify important information.
      </p>
    </div>
  )
}
