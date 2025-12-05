import { useState, useEffect } from 'react'
import { authService } from './supabase'

export function useAuth() {
  const [user, setUser] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [isAllowed, setIsAllowed] = useState(false)

  useEffect(() => {
    // Check active session
    authService.getSession().then((session) => {
      setUser(session?.user ?? null)
      setIsAllowed(authService.isAllowedUser(session?.user?.email))
      setLoading(false)
    })

    // Listen for auth changes
    const { data: { subscription } } = authService.onAuthStateChange((session) => {
      setUser(session?.user ?? null)
      setIsAllowed(authService.isAllowedUser(session?.user?.email))
      setLoading(false)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  return {
    user,
    loading,
    isAllowed,
    signIn: authService.signInWithGoogle,
    signOut: authService.signOut,
  }
}
