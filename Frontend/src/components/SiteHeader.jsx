import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import NotificationCenter from './NotificationCenter'

function SiteHeader() {
  const { user, status, logout, setLanguage } = useAuth()
  const [logoutError, setLogoutError] = useState('')
  const [languageError, setLanguageError] = useState('')
  const [loggingOut, setLoggingOut] = useState(false)
  const navigate = useNavigate()
  const { t, i18n } = useTranslation()

  const handleLogout = async () => {
    setLoggingOut(true)
    setLogoutError('')
    try {
      await logout()
      navigate('/login', { replace: true })
    } catch (error) {
      setLogoutError(t(error.response?.data?.message || 'Could not sign out. Try again.'))
    } finally {
      setLoggingOut(false)
    }
  }

  const changeLanguage = async (event) => {
    const language = event.target.value
    setLanguageError('')
    try {
      await setLanguage(language)
    } catch (error) {
      setLanguageError(
        t(error.response?.data?.message || 'Could not save your language preference.'),
      )
    }
  }

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">
        <Link className="flex items-center gap-3 font-semibold" to="/">
          <span className="grid size-10 place-items-center rounded-xl bg-emerald-700 text-lg text-white">
            C
          </span>
          <span className="text-xl tracking-tight">CivicPulse</span>
        </Link>

        <nav
          aria-label={t('Main navigation')}
          className="flex max-w-full flex-wrap items-center justify-end gap-3 text-sm"
        >
          {status === 'authenticated' && user ? (
            <>
              {user.role === 'citizen' && (
                <>
                  <Link
                    className="hidden rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 md:inline-flex"
                    to="/complaints"
                  >
                    {t('My complaints')}
                  </Link>
                  <Link
                    className="hidden rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 lg:inline-flex"
                    to="/complaints/new"
                  >
                    {t('Submit issue')}
                  </Link>
                </>
              )}
              {user.role === 'admin' && (
                <>
                  <Link
                    className="hidden rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 md:inline-flex"
                    to="/admin/complaints"
                  >
                    {t('Complaint queue')}
                  </Link>
                  <Link
                    className="hidden rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 lg:inline-flex"
                    to="/admin/analytics"
                  >
                    {t('Analytics')}
                  </Link>
                </>
              )}
              {user.role === 'officer' && (
                <Link
                  className="hidden rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 md:inline-flex"
                  to="/officer/dashboard"
                >
                  {t('Assigned cases')}
                </Link>
              )}
              <span className="hidden text-slate-600 sm:inline">
                {user.name} <span className="text-slate-400">· {user.role}</span>
              </span>
              <NotificationCenter />
              <Link
                className="rounded-lg px-3 py-2 font-medium text-emerald-800 hover:bg-emerald-50"
                to="/dashboard"
              >
                {t('Dashboard')}
              </Link>
              <button
                className="rounded-lg border border-slate-300 px-3 py-2 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                disabled={loggingOut}
                onClick={handleLogout}
                type="button"
              >
                {loggingOut ? t('Signing out…') : t('Sign out')}
              </button>
            </>
          ) : (
            <>
              <Link
                className="rounded-lg px-3 py-2 font-medium text-slate-700 hover:bg-slate-50"
                to="/login"
              >
                {t('Sign in')}
              </Link>
              <Link
                className="rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
                to="/register"
              >
                {t('Create account')}
              </Link>
            </>
          )}
          <label className="sr-only" htmlFor="language-select">{t('Language')}</label>
          <select
            aria-label={t('Language')}
            className="rounded-lg border border-slate-300 bg-white px-2 py-2 text-sm text-slate-700"
            id="language-select"
            onChange={changeLanguage}
            value={i18n.resolvedLanguage === 'ta' ? 'ta' : 'en'}
          >
            <option value="en">{t('English')}</option>
            <option value="ta">{t('Tamil')}</option>
          </select>
        </nav>
      </div>
      {(logoutError || languageError) && (
        <p className="mx-auto max-w-6xl px-5 pb-3 text-sm text-red-700" role="alert">
          {logoutError || languageError}
        </p>
      )}
    </header>
  )
}

export default SiteHeader
