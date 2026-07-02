import { useState } from 'react'
import { useAuth } from './hooks/useAuth'
import { LoginPage } from './pages/LoginPage'
import { Dashboard } from './pages/Dashboard'

export default function App() {
  const { user, loading, login, register, logout } = useAuth()
  const [page, setPage] = useState('login')

  if (loading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <div className="animate-spin w-8 h-8 border-4 border-blue-600 border-t-transparent rounded-full" />
      </div>
    )
  }

  if (!user) {
    if (page === 'register') {
      return <LoginPage mode="register" onSwitch={() => setPage('login')} onSubmit={register} />
    }
    return <LoginPage mode="login" onSwitch={() => setPage('register')} onSubmit={login} />
  }

  return <Dashboard user={user} onLogout={logout} />
}
