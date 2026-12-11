import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import api from '../services/api'
import { connectRealtime, disconnectRealtime } from '../services/realtime'
import i18n from '../i18n'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [status, setStatus] = useState('loading')
  const [authError, setAuthError] = useState('')

  const refreshSession = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me')
      setUser(data.user)
      const language = data.user.preferredLanguage || 'en'
      await i18n.changeLanguage(language)
      window.localStorage.setItem('civicpulse-language', language)
      setStatus('authenticated')
      setAuthError('')
      return data.user
    } catch (error) {
      setUser(null)
      if (error.response?.status === 401) {
        setStatus('anonymous')
        setAuthError('')
      } else {
        setStatus('error')
        setAuthError(
          error.response?.data?.message || 'Could not check your session. Try again.',
        )
      }
      return null
    }
  }, [])

  useEffect(() => {
    refreshSession()
  }, [refreshSession])

  useEffect(() => {
    if (status !== 'authenticated' || !user) {
      disconnectRealtime()
      return undefined
    }
    connectRealtime()
    return disconnectRealtime
  }, [status, user])

  const login = async (credentials) => {
    const { data } = await api.post('/auth/login', credentials)
    setUser(data.user)
    await i18n.changeLanguage(data.user.preferredLanguage || 'en')
    window.localStorage.setItem('civicpulse-language', data.user.preferredLanguage || 'en')
    setStatus('authenticated')
    setAuthError('')
    return data.user
  }

  const register = async (details) => {
    const { data } = await api.post('/auth/register', details)
    setUser(data.user)
    await i18n.changeLanguage(data.user.preferredLanguage || 'en')
    window.localStorage.setItem('civicpulse-language', data.user.preferredLanguage || 'en')
    setStatus('authenticated')
    setAuthError('')
    return data.user
  }

  const logout = async () => {
    try {
      await api.post('/auth/logout')
    } catch (error) {
      if (error.response?.status !== 401) throw error
    }

    setUser(null)
    setStatus('anonymous')
    setAuthError('')
  }

  const setLanguage = async (language) => {
    if (status === 'authenticated') {
      const { data } = await api.patch('/auth/language', { language })
      setUser(data.user)
    }
    await i18n.changeLanguage(language)
    window.localStorage.setItem('civicpulse-language', language)
  }

  return (
    <AuthContext.Provider
      value={{ user, status, authError, login, register, logout, refreshSession, setLanguage }}
    >
      {children}
    </AuthContext.Provider>
  )
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider.')
  }
  return context
}
