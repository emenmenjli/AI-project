import { useState, useEffect, useRef, useCallback } from 'react'
import { MessageSquare, Plus, Search, Trash2, LogOut, Moon, Sun, Menu, X } from 'lucide-react'
import { chats as chatApi } from '../lib/api'
import { ChatMessage } from '../components/chat/ChatMessage'
import { ChatInput } from '../components/chat/ChatInput'

export function Dashboard({ user, onLogout }) {
  const [chatList, setChatList] = useState([])
  const [activeChat, setActiveChat] = useState(null)
  const [messages, setMessages] = useState([])
  const [streaming, setStreaming] = useState(false)
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark'))
  const [search, setSearch] = useState('')
  const abortRef = useRef(null)

  useEffect(() => {
    chatApi.list().then(({ chats }) => setChatList(chats)).catch(() => {})
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
  }, [dark])

  const loadChat = useCallback(async (id) => {
    setActiveChat(id)
    const { messages: msgs } = await chatApi.get(id)
    setMessages(msgs)
  }, [])

  const newChat = useCallback(async () => {
    const { chat } = await chatApi.create({ title: 'New Chat' })
    setChatList(prev => [chat, ...prev])
    setActiveChat(chat.id)
    setMessages([])
  }, [])

  const deleteChat = useCallback(async (id, e) => {
    e.stopPropagation()
    await chatApi.delete(id)
    setChatList(prev => prev.filter(c => c.id !== id))
    if (activeChat === id) {
      setActiveChat(null)
      setMessages([])
    }
  }, [activeChat])

  const sendMessage = useCallback(async (content) => {
    if (!activeChat) return
    setStreaming(true)

    const userMsg = { id: 'temp-' + Date.now(), role: 'user', content }
    setMessages(prev => [...prev, userMsg])

    try {
      const res = await chatApi.sendMessage(activeChat, content)
      if (!res.ok) {
        const err = await res.json()
        throw new Error(err.error)
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let fullText = ''

      setMessages(prev => [...prev, { id: 'streaming', role: 'assistant', content: '' }])

      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        const text = decoder.decode(value, { stream: true })
        if (text) {
          fullText += text
          setMessages(prev => prev.map(m =>
            m.id === 'streaming' ? { ...m, content: fullText } : m
          ))
        }
      }

      // Replace streaming msg with final
      setMessages(prev => prev.map(m =>
        m.id === 'streaming' ? { ...m, id: 'final-' + Date.now() } : m
      ))

      // Refresh chat list (title may have updated)
      const { chats } = await chatApi.list()
      setChatList(chats)
    } catch (err) {
      setMessages(prev => prev.filter(m => m.id !== 'streaming'))
      if (err.message) alert(err.message)
    } finally {
      setStreaming(false)
    }
  }, [activeChat])

  const filteredChats = chatList.filter(c =>
    c.title.toLowerCase().includes(search.toLowerCase())
  )

  return (
    <div className="h-screen flex overflow-hidden bg-white dark:bg-gray-900">
      {/* Sidebar */}
      <aside className={`${sidebarOpen ? 'w-72' : 'w-0'} flex-shrink-0 bg-gray-50 dark:bg-gray-800 border-r border-gray-200 dark:border-gray-700 transition-all duration-300 flex flex-col`}>
        <div className="p-3 flex items-center gap-2 border-b border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <MessageSquare className="w-5 h-5 text-blue-600 flex-shrink-0" />
            <span className="font-semibold truncate">AI Chat</span>
          </div>
          <button onClick={() => setDark(!dark)} className="btn-ghost p-1.5">
            {dark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        <div className="p-3">
          <button onClick={newChat} className="btn-primary w-full flex items-center justify-center gap-2 text-sm">
            <Plus className="w-4 h-4" /> New Chat
          </button>
        </div>

        <div className="px-3 pb-2">
          <div className="relative">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" />
            <input
              type="text"
              placeholder="Search chats..."
              className="w-full pl-9 pr-3 py-1.5 text-sm bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg focus:outline-none focus:ring-1 focus:ring-blue-500"
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>
        </div>

        <nav className="flex-1 overflow-y-auto px-2 pb-2 space-y-0.5">
          {filteredChats.map(chat => (
            <div
              key={chat.id}
              onClick={() => loadChat(chat.id)}
              className={`group flex items-center gap-2 px-3 py-2 rounded-lg cursor-pointer text-sm transition-colors ${
                activeChat === chat.id
                  ? 'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300'
                  : 'hover:bg-gray-200 dark:hover:bg-gray-700'
              }`}
            >
              <MessageSquare className="w-4 h-4 flex-shrink-0 opacity-60" />
              <span className="truncate flex-1">{chat.title}</span>
              <button
                onClick={e => deleteChat(chat.id, e)}
                className="opacity-0 group-hover:opacity-100 p-0.5 hover:text-red-500 transition-all"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
          {filteredChats.length === 0 && (
            <p className="text-sm text-gray-400 text-center py-4">
              {search ? 'No chats found' : 'No chats yet'}
            </p>
          )}
        </nav>

        <div className="p-3 border-t border-gray-200 dark:border-gray-700">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 bg-blue-600 rounded-full flex items-center justify-center text-white text-xs font-medium">
              {user.name[0]?.toUpperCase() || 'U'}
            </div>
            <span className="text-sm truncate flex-1">{user.name || user.email}</span>
            <button onClick={onLogout} className="btn-ghost p-1.5" title="Sign out">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main chat area */}
      <main className="flex-1 flex flex-col min-w-0">
        {activeChat ? (
          <>
            <div className="flex-1 overflow-y-auto">
              {messages.length === 0 ? (
                <div className="h-full flex items-center justify-center text-gray-400">
                  <div className="text-center">
                    <MessageSquare className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p className="text-lg font-medium">Start a conversation</p>
                    <p className="text-sm">Type a message below to begin</p>
                  </div>
                </div>
              ) : (
                <div className="max-w-3xl mx-auto py-6 px-4 space-y-4">
                  {messages.map(msg => (
                    <ChatMessage key={msg.id} message={msg} />
                  ))}
                </div>
              )}
            </div>
            <ChatInput onSend={sendMessage} disabled={streaming} />
          </>
        ) : (
          <div className="flex-1 flex items-center justify-center text-gray-400">
            <div className="text-center">
              <MessageSquare className="w-16 h-16 mx-auto mb-4 opacity-30" />
              <h2 className="text-xl font-medium text-gray-500 dark:text-gray-300">AI Chat</h2>
              <p className="text-sm mt-1">Select a chat or create a new one</p>
              <button onClick={newChat} className="btn-primary mt-4">
                <Plus className="w-4 h-4 inline mr-1" /> New Chat
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Mobile toggle */}
      <button
        onClick={() => setSidebarOpen(!sidebarOpen)}
        className="fixed bottom-4 left-4 z-50 lg:hidden btn-ghost bg-white dark:bg-gray-800 shadow-lg border border-gray-200 dark:border-gray-700 p-2 rounded-lg"
      >
        {sidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
      </button>
    </div>
  )
}
