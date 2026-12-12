import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import api from '../services/api'

function useComplaintList(endpoint, page, filters) {
  const { t } = useTranslation()
  const [complaints, setComplaints] = useState([])
  const [pagination, setPagination] = useState(null)
  const [stats, setStats] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    const params = { page, limit: 10 }

    for (const [key, value] of Object.entries(filters)) {
      if (value) params[key] = value
    }

    setLoading(true)
    setError('')
    api
      .get(endpoint, { params, signal: controller.signal })
      .then(({ data }) => {
        setComplaints(data.complaints)
        setPagination(data.pagination)
        setStats(data.stats || null)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) {
          setError(
            t(
              requestError.response?.data?.message ||
                'Could not load complaints. Please try again.',
            ),
          )
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false)
      })

    return () => controller.abort()
  }, [endpoint, page, filters, reloadKey, t])

  const retry = () => setReloadKey((current) => current + 1)

  return { complaints, pagination, stats, loading, error, retry }
}

export default useComplaintList
