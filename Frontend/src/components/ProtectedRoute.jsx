import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'

function ProtectedRoute({ allowedRoles }) {
  const { user, status, authError, refreshSession } = useAuth()
  const location = useLocation()
  const { t } = useTranslation()

  if (status === 'loading') {
    return <PageMessage message={t('Checking your session…')} />
  }

  if (status === 'error') {
    return (
      <PageMessage
        message={t(authError || 'Your session could not be checked.')}
        action={
          <button
            className="mt-4 rounded-lg bg-emerald-700 px-4 py-2 font-medium text-white hover:bg-emerald-800"
            onClick={refreshSession}
            type="button"
          >
            {t('Try again')}
          </button>
        }
      />
    )
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />
  }

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return <Navigate to="/dashboard" replace />
  }

  return <Outlet />
}

export function GuestRoute() {
  const { user, status } = useAuth()
  const { t } = useTranslation()
  if (status === 'loading') return <PageMessage message={t('Checking your session…')} />
  if (user) return <Navigate to="/dashboard" replace />
  return <Outlet />
}

function PageMessage({ message, action }) {
  return (
    <main className="mx-auto flex min-h-[55vh] max-w-3xl flex-col items-center justify-center px-5 text-center">
      <p className="text-lg font-medium text-slate-700" role="status">
        {message}
      </p>
      {action}
    </main>
  )
}

export default ProtectedRoute
