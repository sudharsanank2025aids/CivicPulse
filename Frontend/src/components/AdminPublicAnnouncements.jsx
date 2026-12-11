import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../services/api'

function AdminPublicAnnouncements() {
  const { t, i18n } = useTranslation()
  const [announcements, setAnnouncements] = useState([])
  const [form, setForm] = useState({ title: '', message: '' })
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const loadAnnouncements = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const { data } = await api.get('/admin/public-announcements')
      setAnnouncements(data.announcements)
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not load public announcements.'))
    } finally {
      setLoading(false)
    }
  }, [t])

  useEffect(() => {
    void loadAnnouncements()
  }, [loadAnnouncements])

  const createAnnouncement = async (event) => {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await api.post('/admin/public-announcements', {
        ...form,
        language: i18n.resolvedLanguage === 'ta' ? 'ta' : 'en',
        isPublished: true,
      })
      setForm({ title: '', message: '' })
      await loadAnnouncements()
    } catch (requestError) {
      setError(t(
        requestError.response?.data?.errors?.[0]?.message ||
          requestError.response?.data?.message ||
          'Could not publish announcement.',
      ))
    } finally {
      setSaving(false)
    }
  }

  const toggleAnnouncement = async (announcement) => {
    setError('')
    try {
      await api.patch(`/admin/public-announcements/${announcement._id}`, {
        isPublished: !announcement.isPublished,
      })
      await loadAnnouncements()
    } catch (requestError) {
      setError(t(requestError.response?.data?.message || 'Could not update announcement.'))
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6" id="public-announcements">
      <div>
        <h2 className="font-semibold text-slate-900">{t('Public announcements')}</h2>
        <p className="mt-1 text-sm text-slate-600">{t('Publish civic service notices for the public portal. Choose Tamil or English using the site language selector.')}</p>
      </div>
      {error && <p className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      <form className="mt-4 grid gap-3" onSubmit={createAnnouncement}>
        <label className="text-sm font-medium text-slate-700">
          {t('Announcement title')}
          <input
            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            maxLength={120}
            minLength={3}
            onChange={(event) => setForm((value) => ({ ...value, title: event.target.value }))}
            required
            value={form.title}
          />
        </label>
        <label className="text-sm font-medium text-slate-700">
          {t('Announcement message')}
          <textarea
            className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2"
            maxLength={1000}
            minLength={3}
            onChange={(event) => setForm((value) => ({ ...value, message: event.target.value }))}
            required
            value={form.message}
          />
        </label>
        <button
          className="justify-self-start rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
          disabled={saving}
          type="submit"
        >
          {saving ? t('Publishing…') : t('Publish announcement')}
        </button>
      </form>

      <div className="mt-6 border-t border-slate-100 pt-4">
        <h3 className="text-sm font-semibold text-slate-800">{t('Announcement history')}</h3>
        {loading ? (
          <p className="mt-3 text-sm text-slate-500" role="status">{t('Loading announcements…')}</p>
        ) : announcements.length ? (
          <ul className="mt-2 divide-y divide-slate-100">
            {announcements.map((announcement) => (
              <li className="flex flex-col gap-3 py-3 sm:flex-row sm:items-start sm:justify-between" key={announcement._id}>
                <div>
                  <p className="font-medium text-slate-900">{announcement.title}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{announcement.message}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {t(announcement.language === 'ta' ? 'Tamil' : 'English')} · {t(announcement.isPublished ? 'Published' : 'Unpublished')}
                  </p>
                </div>
                <button
                  className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium hover:bg-slate-50"
                  onClick={() => toggleAnnouncement(announcement)}
                  type="button"
                >
                  {t(announcement.isPublished ? 'Unpublish' : 'Publish')}
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-3 text-sm text-slate-500">{t('No public announcements yet.')}</p>
        )}
      </div>
    </section>
  )
}

export default AdminPublicAnnouncements
