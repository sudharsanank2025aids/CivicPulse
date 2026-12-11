import { useEffect, useState } from 'react'
import api from '../services/api'

function useComplaint(endpoint, complaintId) {
  const [complaint, setComplaint] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let active = true
    setLoading(true)
    setError('')

    api
      .get(`${endpoint}/${encodeURIComponent(complaintId)}`)
      .then(({ data }) => {
        if (active) setComplaint(data.complaint)
      })
      .catch((requestError) => {
        if (active) {
          setError(
            requestError.response?.data?.message ||
              'Could not load this complaint. Please try again.',
          )
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [endpoint, complaintId, reloadKey])

  const reload = () => setReloadKey((current) => current + 1)

  return { complaint, loading, error, reload }
}

export default useComplaint
