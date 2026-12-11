import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { useTranslation } from 'react-i18next'

function ImageGallery({ images = [], title }) {
  const { t } = useTranslation()
  const [selectedImage, setSelectedImage] = useState(null)

  useEffect(() => {
    if (!selectedImage) return undefined

    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setSelectedImage(null)
    }

    window.addEventListener('keydown', closeOnEscape)
    return () => window.removeEventListener('keydown', closeOnEscape)
  }, [selectedImage])

  if (!images.length) return null

  return (
    <section className="mt-6 border-t border-slate-100 pt-5">
      <h2 className="text-lg font-semibold text-slate-900">{title}</h2>
      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {images.map((image, index) => (
          <button
            aria-label={t('View {{title}} {{index}}', { title, index: index + 1 })}
            className="group relative aspect-[4/3] overflow-hidden rounded-xl border border-slate-200 bg-slate-100 text-left focus:outline-none focus:ring-2 focus:ring-emerald-700 focus:ring-offset-2"
            key={image.publicId}
            onClick={() => setSelectedImage(image)}
            type="button"
          >
            <GalleryThumbnail image={image} alt={`${title} ${index + 1}`} />
          </button>
        ))}
      </div>

      {selectedImage && (
        <div
          aria-label={t('{{title}} preview', { title })}
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
          onClick={(event) => {
            if (event.target === event.currentTarget) setSelectedImage(null)
          }}
          role="dialog"
        >
          <button
            aria-label={t('Close image preview')}
            className="absolute right-4 top-4 rounded-full bg-white/10 p-2 text-white hover:bg-white/20"
            onClick={() => setSelectedImage(null)}
            type="button"
          >
            <X aria-hidden="true" className="size-6" />
          </button>
          <img
            alt={title}
            className="max-h-[90vh] max-w-full rounded-lg object-contain"
            src={selectedImage.url}
          />
        </div>
      )}
    </section>
  )
}

function GalleryThumbnail({ image, alt }) {
  const { t } = useTranslation()
  const [state, setState] = useState('loading')

  return (
    <>
      {state === 'loading' && (
        <span
          aria-label={t('Loading image')}
          className="absolute inset-0 animate-pulse bg-slate-200"
          role="status"
        />
      )}
      {state === 'error' ? (
        <span className="absolute inset-0 flex items-center justify-center px-3 text-center text-sm text-slate-600">
          {t('Image unavailable')}
        </span>
      ) : (
        <img
          alt={alt}
          className="size-full object-cover transition-transform group-hover:scale-105"
          loading="lazy"
          onError={() => setState('error')}
          onLoad={() => setState('loaded')}
          src={image.url}
        />
      )}
    </>
  )
}

export default ImageGallery
