import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import ComplaintInformation from '../../components/ComplaintInformation'
import ComplaintTimeline from '../../components/ComplaintTimeline'
import useComplaint from '../../hooks/useComplaint'
import useRealtimeEvent from '../../hooks/useRealtimeEvent'
import api from '../../services/api'
import AiComplaintReview from './AiComplaintReview'
import { useTranslation } from 'react-i18next'

function AdminComplaintDetails() {
  const { id } = useParams()
  const { t } = useTranslation()
  const { complaint, loading, error, reload } = useComplaint('/admin/complaints', id)
  const [officers, setOfficers] = useState([])
  const [selectedOfficer, setSelectedOfficer] = useState('')
  const [department, setDepartment] = useState('')
  const [assignmentNotes, setAssignmentNotes] = useState('')
  const [assignmentError, setAssignmentError] = useState('')
  const [assignmentMessage, setAssignmentMessage] = useState('')
  const [savingAssignment, setSavingAssignment] = useState(false)
  const [notes, setNotes] = useState('')
  const [actionError, setActionError] = useState('')
  const [message, setMessage] = useState('')
  const [savingStatus, setSavingStatus] = useState('')
  const [savingVerification, setSavingVerification] = useState('')

  useEffect(() => {
    api.get('/admin/officers')
      .then(({ data }) => setOfficers(data.officers))
      .catch((requestError) => {
        setAssignmentError(t(requestError.response?.data?.message || 'Could not load officer accounts.'))
      })
  }, [t])
  useEffect(() => {
    if (complaint) {
      setSelectedOfficer(complaint.assignedOfficer?._id || '')
      setDepartment(complaint.department || '')
    }
  }, [complaint])
  useRealtimeEvent('complaint:updated', reload)

  const assignComplaint = async (event) => {
    event.preventDefault()
    setSavingAssignment(true)
    setAssignmentError('')
    setAssignmentMessage('')
    try {
      const { data } = await api.patch(`/admin/complaints/${encodeURIComponent(id)}/assign`, {
        officerId: selectedOfficer,
        department,
        notes: assignmentNotes,
      })
      setAssignmentMessage(t(data.message))
      setAssignmentNotes('')
      reload()
    } catch (requestError) {
      setAssignmentError(t(
        requestError.response?.data?.errors?.[0]?.message ||
          requestError.response?.data?.message ||
          'Could not assign this complaint.',
      ))
    } finally {
      setSavingAssignment(false)
    }
  }

  const updateStatus = async (status) => {
    if (
      status === 'Rejected' &&
      !window.confirm(t('Reject this complaint? This decision will be recorded in its timeline.'))
    ) {
      return
    }

    setSavingStatus(status)
    setActionError('')
    setMessage('')
    try {
      const { data } = await api.patch(`/admin/complaints/${encodeURIComponent(id)}/status`, {
        status,
        notes,
      })
      setMessage(t(data.message))
      setNotes('')
      reload()
    } catch (requestError) {
      setActionError(
        t(requestError.response?.data?.message || 'Could not update this complaint.'),
      )
    } finally {
      setSavingStatus('')
    }
  }

  const reviewVerification = async (action) => {
    setSavingVerification(action)
    setActionError('')
    setMessage('')
    try {
      const { data } = await api.patch(`/admin/complaints/${encodeURIComponent(id)}/verification`, {
        action,
        notes,
      })
      setMessage(t(data.message))
      setNotes('')
      reload()
    } catch (requestError) {
      setActionError(t(requestError.response?.data?.message || 'Could not review this resolution.'))
    } finally {
      setSavingVerification('')
    }
  }

  if (loading) return <PageMessage message={t('Loading complaint details…')} />
  if (error) {
    return (
      <PageMessage
        message={error}
        action={
          <>
            <button className="font-semibold underline" onClick={reload} type="button">
              {t('Try again')}
            </button>
            <Link className="font-semibold text-emerald-800 underline" to="/admin/complaints">
              {t('Complaint queue')}
            </Link>
          </>
        }
      />
    )
  }

  const canStartReview = complaint.status === 'Submitted'
  const canReject = ['Submitted', 'Under Review'].includes(complaint.status)

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <Link
        className="text-sm font-semibold text-emerald-800 hover:underline"
        to="/admin/complaints"
      >
        ← {t('Back to complaint queue')}
      </Link>
      <div className="mt-5">
        <ComplaintInformation complaint={complaint} showCitizen />
      </div>
      <AiComplaintReview complaint={complaint} onUpdated={reload} />
      {complaint.status === 'Resolution Disputed' && (
        <section className="mt-6 rounded-2xl border border-rose-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold text-slate-900">{t('Review disputed resolution')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('Review the citizen’s feedback, officer notes and evidence before deciding.')}
          </p>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t('Review note (optional)')}
            <textarea
              className="mt-1.5 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2.5"
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </label>
          <div className="mt-4 flex flex-wrap gap-3">
            <button
              className="rounded-lg bg-emerald-700 px-4 py-2.5 text-sm font-medium text-white disabled:opacity-60"
              disabled={Boolean(savingVerification)}
              onClick={() => void reviewVerification('approve')}
              type="button"
            >
              {savingVerification === 'approve' ? t('Approving…') : t('Approve resolution')}
            </button>
            <button
              className="rounded-lg border border-rose-300 px-4 py-2.5 text-sm font-medium text-rose-800 disabled:opacity-60"
              disabled={Boolean(savingVerification)}
              onClick={() => void reviewVerification('reopen')}
              type="button"
            >
              {savingVerification === 'reopen' ? t('Reopening…') : t('Reopen complaint')}
            </button>
          </div>
        </section>
      )}
      {message && (
        <p className="mt-5 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">
          {message}
        </p>
      )}

      {(canStartReview || canReject) && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold text-slate-900">{t('Review complaint')}</h2>
          <p className="mt-1 text-sm leading-6 text-slate-600">
            {t('Review new submissions. Assignment and officer progress are recorded in the complaint history.')}
          </p>
          <label className="mt-4 block text-sm font-medium text-slate-700">
            {t('Review note (optional)')}
            <textarea
              className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
              maxLength={500}
              onChange={(event) => setNotes(event.target.value)}
              value={notes}
            />
          </label>
          {actionError && (
            <p className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">
              {actionError}
            </p>
          )}
          <div className="mt-4 flex flex-wrap gap-3">
            {canStartReview && (
              <button
                className="rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-60"
                disabled={Boolean(savingStatus)}
                onClick={() => updateStatus('Under Review')}
                type="button"
              >
                {savingStatus === 'Under Review' ? t('Updating…') : t('Mark under review')}
              </button>
            )}
            {canReject && (
              <button
                className="rounded-lg border border-red-300 px-4 py-2.5 font-medium text-red-800 hover:bg-red-50 disabled:opacity-60"
                disabled={Boolean(savingStatus)}
                onClick={() => updateStatus('Rejected')}
                type="button"
              >
                {savingStatus === 'Rejected' ? t('Updating…') : t('Reject complaint')}
              </button>
            )}
          </div>
        </section>
      )}

      {!['Resolved', 'Rejected', 'Awaiting Verification', 'Resolution Disputed'].includes(complaint.status) && (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
          <h2 className="text-lg font-semibold text-slate-900">{t('Assign to an officer')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('Assignment grants the selected active officer access to this report and its uploaded evidence.')}
          </p>
          <form className="mt-4 grid gap-4 sm:grid-cols-2" onSubmit={assignComplaint}>
            <label className="text-sm font-medium text-slate-700">
              {t('Officer')}
              <select
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                onChange={(event) => setSelectedOfficer(event.target.value)}
                required
                value={selectedOfficer}
              >
                <option value="">{t('Select an active officer')}</option>
                {officers.map((officer) => (
                  <option disabled={!officer.isActive} key={officer._id} value={officer._id}>
                    {officer.name} · {t(officer.isActive ? 'Active' : 'Inactive')}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('Department')}
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                maxLength={100}
                onChange={(event) => setDepartment(event.target.value)}
                value={department}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {t('Assignment note (optional)')}
              <textarea
                className="mt-1.5 min-h-20 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100"
                maxLength={500}
                onChange={(event) => setAssignmentNotes(event.target.value)}
                value={assignmentNotes}
              />
            </label>
            {assignmentError && <p className="text-sm text-red-800 sm:col-span-2" role="alert">{assignmentError}</p>}
            {assignmentMessage && <p className="text-sm text-emerald-900 sm:col-span-2" role="status">{assignmentMessage}</p>}
            <button
              className="rounded-lg bg-emerald-700 px-4 py-2.5 font-medium text-white hover:bg-emerald-800 disabled:opacity-60 sm:justify-self-start"
              disabled={savingAssignment || !officers.some((officer) => officer._id === selectedOfficer && officer.isActive)}
              type="submit"
            >
              {savingAssignment ? t('Assigning…') : t(complaint.assignedOfficer ? 'Reassign complaint' : 'Assign complaint')}
            </button>
          </form>
        </section>
      )}

      <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <h2 className="text-lg font-semibold text-slate-900">{t('Complaint timeline')}</h2>
        <div className="mt-6">
          <ComplaintTimeline timeline={complaint.timeline} />
        </div>
      </section>
    </main>
  )
}

function PageMessage({ message, action }) {
  return (
    <main className="mx-auto flex min-h-[55vh] flex-col items-center justify-center gap-4 px-5 text-center">
      <p className="text-lg text-slate-700" role="status">{message}</p>
      <div className="flex flex-wrap justify-center gap-4">{action}</div>
    </main>
  )
}

export default AdminComplaintDetails
