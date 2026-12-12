import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { CheckCircle2 } from 'lucide-react'
import { COMPLAINT_CATEGORIES } from '../../constants/complaints'
import api from '../../services/api'

const initialForm = {
  title: '',
  description: '',
  category: '',
  address: '',
  area: '',
  city: '',
  district: '',
  state: '',
  pincode: '',
}

const inputClass =
  'mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 outline-none focus:border-emerald-700 focus:ring-2 focus:ring-emerald-100'

function SubmitComplaint() {
  const { t, i18n } = useTranslation()
  const [form, setForm] = useState(initialForm)
  const [selectedImages, setSelectedImages] = useState([])
  const [submitting, setSubmitting] = useState(false)
  const [uploadProgress, setUploadProgress] = useState(0)
  const [errors, setErrors] = useState([])
  const [error, setError] = useState('')
  const [imageError, setImageError] = useState('')
  const [createdComplaint, setCreatedComplaint] = useState(null)
  const [aiAssist, setAiAssist] = useState(null)
  const [aiAssistError, setAiAssistError] = useState('')
  const [aiAssistLoading, setAiAssistLoading] = useState(false)
  const submitLock = useRef(false)
  const previewUrls = useRef(new Set())

  useEffect(
    () => () => {
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
      previewUrls.current.clear()
    },
    [],
  )

  const updateForm = (event) => {
    setForm((current) => ({ ...current, [event.target.name]: event.target.value }))
  }

  const selectImages = (event) => {
    const files = Array.from(event.target.files || [])
    event.target.value = ''
    setImageError('')

    if (selectedImages.length + files.length > 5) {
      setImageError(t('Select no more than 5 images.'))
      return
    }

    const invalidFile = files.find(
      (file) =>
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) ||
        file.size > 5 * 1024 * 1024,
    )
    if (invalidFile) {
      setImageError(
        t('Choose JPEG, PNG, or WEBP images that are no larger than 5 MB each.'),
      )
      return
    }

    const additions = files.map((file) => {
      const previewUrl = URL.createObjectURL(file)
      previewUrls.current.add(previewUrl)
      return { file, previewUrl }
    })
    setSelectedImages((current) => [...current, ...additions])
  }

  const removeImage = (previewUrl) => {
    URL.revokeObjectURL(previewUrl)
    previewUrls.current.delete(previewUrl)
    setImageError('')
    setSelectedImages((current) =>
      current.filter((image) => image.previewUrl !== previewUrl),
    )
  }

  const getWritingHelp = async () => {
    setAiAssistLoading(true)
    setAiAssistError('')
    setAiAssist(null)
    try {
      const { data } = await api.post('/ai/assist', {
        title: form.title,
        description: form.description,
        language: i18n.resolvedLanguage === 'ta' ? 'ta' : 'en',
        ...(form.category ? { category: form.category } : {}),
      })
      setAiAssist(data.assistance)
    } catch (requestError) {
      setAiAssistError(
        requestError.response?.data?.message ||
          t('AI writing help is unavailable. You can continue with your own draft.'),
      )
    } finally {
      setAiAssistLoading(false)
    }
  }

  const applyAiDraft = () => {
    if (!aiAssist) return
    setForm((current) => ({
      ...current,
      title: aiAssist.improvedTitle,
      description: aiAssist.improvedDescription,
      category: aiAssist.suggestedCategory,
    }))
    setAiAssist(null)
  }

  const handleSubmit = async (event) => {
    event.preventDefault()
    if (submitLock.current || imageError) return

    submitLock.current = true
    setSubmitting(true)
    setUploadProgress(0)
    setErrors([])
    setError('')
    setCreatedComplaint(null)

    try {
      let payload = {
        ...form,
        language: i18n.resolvedLanguage === 'ta' ? 'ta' : 'en',
      }
      if (selectedImages.length) {
        payload = new FormData()
        Object.entries({
          ...form,
          language: i18n.resolvedLanguage === 'ta' ? 'ta' : 'en',
        }).forEach(([name, value]) => payload.append(name, value))
        selectedImages.forEach(({ file }) => payload.append('images', file))
      }

      const { data } = await api.post('/complaints', payload, {
        onUploadProgress: (progressEvent) => {
          if (progressEvent.total) {
            setUploadProgress(
              Math.round((progressEvent.loaded / progressEvent.total) * 100),
            )
          }
        },
      })
      setCreatedComplaint(data.complaint)
      setForm(initialForm)
      previewUrls.current.forEach((url) => URL.revokeObjectURL(url))
      previewUrls.current.clear()
      setSelectedImages([])
      setImageError('')
    } catch (requestError) {
      setError(
        requestError.response?.data?.message ||
          t('Your complaint could not be submitted. Please try again.'),
      )
      setErrors(requestError.response?.data?.errors || [])
    } finally {
      submitLock.current = false
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-5xl px-5 py-10 sm:py-14">
      <div className="mb-7">
        <p className="text-sm font-semibold uppercase tracking-wider text-emerald-700">
          {t('Citizen services')}
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">
          {t('Submit a public issue')}
        </h1>
        <p className="mt-2 max-w-2xl leading-7 text-slate-600">
          {t('Add clear details and an address so the appropriate civic team can review your report. You can attach up to five photos.')}
        </p>
      </div>

      {createdComplaint && (
        <div
          className="mb-6 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between"
          role="status"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-700" />
            <div>
              <p className="font-semibold text-emerald-950">{t('Complaint submitted')}</p>
              <p className="mt-1 text-sm text-emerald-900">
                {t('Your reference ID is {{id}}.', { id: createdComplaint.complaintId })}
              </p>
            </div>
          </div>
          <Link
            className="font-semibold text-emerald-900 underline underline-offset-2"
            to={`/complaints/${createdComplaint.complaintId}`}
          >
            {t('View complaint')}
          </Link>
        </div>
      )}

      <form
        className="space-y-7 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8"
        onSubmit={handleSubmit}
      >
        {error && (
          <div className="rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">
            <p className="font-semibold">{error}</p>
            {errors.length > 0 && (
              <ul className="mt-2 list-inside list-disc space-y-1">
                {errors.map((item, index) => (
                  <li key={`${item.field}-${index}`}>
                    {item.field ? `${item.field}: ` : ''}
                    {t(item.message)}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        {imageError && (
          <p className="rounded-lg bg-red-50 p-4 text-sm text-red-800" role="alert">
            {imageError}
          </p>
        )}

        <section>
          <h2 className="text-lg font-semibold text-slate-900">{t('Issue details')}</h2>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {t('Complaint title')}
              <input
                className={inputClass}
                maxLength={120}
                minLength={5}
                name="title"
                onChange={updateForm}
                placeholder={t('Briefly describe the issue')}
                required
                value={form.title}
              />
            </label>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {t('Detailed description')}
              <textarea
                className={`${inputClass} min-h-32 resize-y`}
                maxLength={5000}
                minLength={20}
                name="description"
                onChange={updateForm}
                placeholder={t('Describe what happened and why it needs attention')}
                required
                value={form.description}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                {t('{{count}}/5000 characters', { count: form.description.length })}
              </span>
            </label>
            <div className="sm:col-span-2">
              <button
                className="rounded-lg border border-violet-300 px-3 py-2 text-sm font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50"
                disabled={aiAssistLoading || submitting || form.title.trim().length < 5 || form.description.trim().length < 20}
                onClick={getWritingHelp}
                type="button"
              >
                {aiAssistLoading ? t('Getting writing suggestions…') : t('Get AI writing help')}
              </button>
              <p className="mt-1.5 text-xs text-slate-500">
                {t('Gemini can suggest clearer wording and useful details. Nothing is changed or submitted until you choose.')}
              </p>
              {aiAssistError && (
                <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900" role="alert">
                  {aiAssistError}
                </p>
              )}
              {aiAssist && (
                <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50/60 p-4">
                  <p className="text-sm font-semibold text-violet-950">{t('Optional AI draft · review before use')}</p>
                  <p className="mt-2 text-sm font-medium text-slate-900">{aiAssist.improvedTitle}</p>
                  <p className="mt-1 whitespace-pre-wrap text-sm leading-6 text-slate-700">{aiAssist.improvedDescription}</p>
                  <p className="mt-3 text-sm text-slate-700">
                    {t('Suggested category:')} <span className="font-semibold">{t(aiAssist.suggestedCategory)}</span>
                  </p>
                  <p className="mt-1 text-sm leading-6 text-slate-600">{aiAssist.categoryExplanation}</p>
                  {!!aiAssist.usefulDetails.length && (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{t('Useful details to add')}</p>
                      <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                        {aiAssist.usefulDetails.map((detail) => <li key={detail}>{detail}</li>)}
                      </ul>
                    </div>
                  )}
                  {!!aiAssist.missingDetails.length && (
                    <div className="mt-3">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-600">{t('Consider including')}</p>
                      <ul className="mt-1 list-inside list-disc text-sm text-slate-700">
                        {aiAssist.missingDetails.map((detail) => <li key={detail}>{detail}</li>)}
                      </ul>
                    </div>
                  )}
                  <button
                    className="mt-4 rounded-lg bg-violet-700 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-800"
                    onClick={applyAiDraft}
                    type="button"
                  >
                    {t('Use suggested draft')}
                  </button>
                </div>
              )}
            </div>
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {t('Category')}
              <select
                className={inputClass}
                name="category"
                onChange={updateForm}
                required
                value={form.category}
              >
                <option disabled value="">
                  {t('Select a category')}
                </option>
                {COMPLAINT_CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {t(category)}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">{t('Issue location')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('Provide an address and locality; this form does not use a map.')}
          </p>
          <div className="mt-4 grid gap-5 sm:grid-cols-2">
            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              {t('Street address')}
              <input
                className={inputClass}
                maxLength={250}
                minLength={5}
                name="address"
                onChange={updateForm}
                required
                value={form.address}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('Area / locality')}
              <input
                className={inputClass}
                maxLength={100}
                minLength={2}
                name="area"
                onChange={updateForm}
                required
                value={form.area}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('City / town')}
              <input
                className={inputClass}
                maxLength={100}
                minLength={2}
                name="city"
                onChange={updateForm}
                required
                value={form.city}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('District')}
              <input
                className={inputClass}
                maxLength={100}
                minLength={2}
                name="district"
                onChange={updateForm}
                required
                value={form.district}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('State')}
              <input
                className={inputClass}
                maxLength={100}
                minLength={2}
                name="state"
                onChange={updateForm}
                required
                value={form.state}
              />
            </label>
            <label className="text-sm font-medium text-slate-700">
              {t('Pincode')}
              <input
                className={inputClass}
                inputMode="numeric"
                maxLength={6}
                minLength={6}
                name="pincode"
                onChange={updateForm}
                pattern="[0-9]{6}"
                placeholder={t('6-digit pincode')}
                required
                title={t('Enter a 6-digit pincode.')}
                value={form.pincode}
              />
            </label>
          </div>
        </section>

        <section>
          <h2 className="text-lg font-semibold text-slate-900">{t('Issue photos')}</h2>
          <p className="mt-1 text-sm text-slate-600">
            {t('JPEG, PNG, or WEBP · up to 5 images · 5 MB maximum per image')}
          </p>
          <input
            accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
            className="mt-4 block w-full cursor-pointer rounded-lg border border-slate-300 bg-white text-sm text-slate-700 file:mr-4 file:rounded-l-lg file:border-0 file:bg-slate-100 file:px-4 file:py-3 file:font-semibold file:text-slate-800 hover:file:bg-slate-200"
            disabled={submitting}
            multiple
            onChange={selectImages}
            type="file"
          />
          {selectedImages.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
              {selectedImages.map(({ file, previewUrl }) => (
                <div className="relative" key={previewUrl}>
                  <img
                    alt={file.name}
                    className="aspect-square w-full rounded-lg border border-slate-200 object-cover"
                    src={previewUrl}
                  />
                  <button
                    aria-label={t('Remove {{name}}', { name: file.name })}
                    className="absolute right-2 top-2 rounded-full bg-slate-950/75 px-2 py-1 text-xs font-semibold text-white hover:bg-slate-950"
                    disabled={submitting}
                    onClick={() => removeImage(previewUrl)}
                    type="button"
                  >
                    {t('Remove')}
                  </button>
                  <p className="mt-1 truncate text-xs text-slate-600">{file.name}</p>
                </div>
              ))}
            </div>
          )}
          {submitting && selectedImages.length > 0 && (
            <div className="mt-4">
              <div
                aria-label={t('Image upload progress')}
                aria-valuemax="100"
                aria-valuemin="0"
                aria-valuenow={uploadProgress}
                className="h-2 overflow-hidden rounded-full bg-slate-100"
                role="progressbar"
              >
                <div
                  className="h-full bg-emerald-700 transition-all"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
              <p className="mt-1 text-sm text-slate-600" role="status">
                {t('Uploading photos…')} {uploadProgress}%
              </p>
            </div>
          )}
        </section>

        <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center sm:justify-between">
          <Link className="text-center text-sm font-medium text-slate-600 hover:text-slate-900" to="/complaints">
            {t('View my complaints')}
          </Link>
          <button
            className="rounded-lg bg-emerald-700 px-5 py-3 font-semibold text-white hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={submitting}
            type="submit"
          >
            {submitting
              ? selectedImages.length > 0
                ? `${t('Uploading photos…')} ${uploadProgress}%`
                : t('Submitting complaint…')
              : t('Submit complaint')}
          </button>
        </div>
      </form>
    </main>
  )
}

export default SubmitComplaint
