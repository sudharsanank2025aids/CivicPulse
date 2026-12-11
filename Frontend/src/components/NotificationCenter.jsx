import { useCallback, useEffect, useState } from 'react'
import { Bell, Check, CheckCheck } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../context/AuthContext'
import useRealtimeEvent from '../hooks/useRealtimeEvent'
import api from '../services/api'

const complaintPathFor = (role, complaintId) => {
  if (!complaintId) return null
  if (role === 'admin') return `/admin/complaints/${complaintId}`
  if (role === 'officer') return `/officer/complaints/${complaintId}`
  return `/complaints/${complaintId}`
}

function NotificationCenter() {
  const { user, status } = useAuth()
  const { t, i18n } = useTranslation()
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/notifications', { params: { limit: 20 } })
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load notifications.'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    if (status === 'authenticated') void loadNotifications()
    else {
      setNotifications([])
      setUnreadCount(0)
    }
  }, [status, loadNotifications])

  const onNotification = useCallback((notification) => {
    setNotifications((current) => [
      notification,
      ...current.filter((item) => item._id !== notification._id),
    ].slice(0, 20))
    if (!notification.readAt) setUnreadCount((count) => count + 1)
  }, [])
  useRealtimeEvent('notification:new', onNotification, status === 'authenticated')

  const markRead = async (id) => {
    setError('')
    try {
      const { data } = await api.patch(`/notifications/${id}/read`)
      setNotifications((current) =>
        current.map((item) => item._id === id ? data.notification : item),
      )
      setUnreadCount((count) => Math.max(0, count - 1))
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not update notification.'))
    }
  }

  const markAllRead = async () => {
    setError('')
    try {
      await api.patch('/notifications/read-all')
      const readAt = new Date().toISOString()
      setNotifications((current) => current.map((item) => ({ ...item, readAt })))
      setUnreadCount(0)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not update notifications.'))
    }
  }

  if (status !== 'authenticated' || !user) return null

  return (
    <div className="relative">
      <button
        aria-expanded={open}
        aria-label={t('Notifications, {{count}} unread', { count: unreadCount })}
        className="relative rounded-lg border border-slate-300 p-2 text-slate-700 hover:bg-slate-50"
        onClick={() => {
          setOpen((value) => !value)
          if (!open) void loadNotifications()
        }}
        type="button"
      >
        <Bell aria-hidden="true" className="size-5" />
        {unreadCount > 0 && (
          <span className="absolute -right-1 -top-1 min-w-5 rounded-full bg-rose-600 px-1 text-center text-xs leading-5 text-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>
      {open && (
        <section
          aria-label={t('Notification center')}
          className="absolute right-0 top-full z-50 mt-2 w-[min(22rem,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
        >
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <h2 className="font-semibold text-slate-900">{t('Notifications')}</h2>
            <button
              className="inline-flex items-center gap-1 text-xs font-medium text-emerald-800 disabled:opacity-50"
              disabled={!unreadCount}
              onClick={markAllRead}
              type="button"
            >
              <CheckCheck aria-hidden="true" className="size-4" />
              {t('Mark all read')}
            </button>
          </div>
          {error && <p className="px-4 py-2 text-sm text-red-700" role="alert">{error}</p>}
          {loading && notifications.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">{t('Loading notifications…')}</p>
          ) : notifications.length === 0 ? (
            <p className="px-4 py-6 text-sm text-slate-500">{t('You are all caught up.')}</p>
          ) : (
            <ul className="max-h-96 divide-y divide-slate-100 overflow-y-auto">
              {notifications.map((notification) => {
                const path = complaintPathFor(user.role, notification.complaintId)
                return (
                  <li
                    className={`flex items-start gap-3 px-4 py-3 ${notification.readAt ? '' : 'bg-emerald-50/60'}`}
                    key={notification._id}
                  >
                    <div className="min-w-0 flex-1">
                      {path ? (
                        <Link
                          className="block"
                          onClick={() => {
                            if (!notification.readAt) void markRead(notification._id)
                            setOpen(false)
                          }}
                          to={path}
                        >
                          <span className="block text-sm font-medium text-slate-900">
                            {t(notification.title)}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-slate-600">
                            {notificationMessage(notification, t)}
                          </span>
                        </Link>
                      ) : (
                        <>
                          <span className="block text-sm font-medium text-slate-900">
                            {t(notification.title)}
                          </span>
                          <span className="mt-1 block text-xs leading-5 text-slate-600">
                            {notificationMessage(notification, t)}
                          </span>
                        </>
                      )}
                      <time className="mt-1 block text-xs text-slate-400" dateTime={notification.createdAt}>
                        {new Date(notification.createdAt).toLocaleString(
                          i18n.resolvedLanguage === 'ta' ? 'ta-IN' : 'en-IN',
                        )}
                      </time>
                    </div>
                    {!notification.readAt && (
                      <button
                        aria-label={t('Mark notification as read')}
                        className="rounded p-1 text-emerald-800 hover:bg-emerald-100"
                        onClick={() => void markRead(notification._id)}
                        type="button"
                      >
                        <Check aria-hidden="true" className="size-4" />
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      )}
    </div>
  )
}

function notificationMessage(notification, t) {
  if (notification.type === 'complaint_submitted') {
    return t('Complaint {{id}}: {{title}}', {
      id: notification.complaintId,
      title: notification.message.split(': ').slice(1).join(': '),
    })
  }
  if (notification.type === 'complaint_assigned') {
    return t('Complaint {{id}} was assigned to an officer.', { id: notification.complaintId })
  }
  if (notification.complaintId && notification.status) {
    return t('Complaint {{id}} is now {{status}}.', {
      id: notification.complaintId,
      status: t(notification.status),
    })
  }
  return notification.message
}

export default NotificationCenter
