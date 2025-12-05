import React from 'react'
import { useAuth } from './auth/useAuth'
import { LoginPage } from './components/LoginPage'
import { ChatPage } from './components/ChatPage'

function App() {
  const { user, loading, isAllowed } = useAuth()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-xl">Loading...</div>
      </div>
    )
  }

  if (!user || !isAllowed) {
    return <LoginPage />
  }

  return <ChatPage />
}

export default App
