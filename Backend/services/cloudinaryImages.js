const { cloudinary, isCloudinaryConfigured } = require('../config/cloudinary')

const configurationError = () => {
  const error = new Error(
    'Image uploads are unavailable. Configure the Cloudinary environment variables first.',
  )
  error.statusCode = 503
  return error
}

const deleteCloudinaryImages = async (images) => {
  if (!images.length) return
  if (!isCloudinaryConfigured()) throw configurationError()

  const results = await Promise.all(
    images.map(({ publicId }) =>
      cloudinary.uploader.destroy(publicId, { resource_type: 'image' }),
    ),
  )
  if (results.some((result) => !['ok', 'not found'].includes(result.result))) {
    throw new Error('Cloudinary did not confirm deletion of every uploaded image.')
  }
}

const uploadSingleImage = (file, folder) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: 'image',
        unique_filename: true,
        overwrite: false,
      },
      (error, result) => {
        if (error) return reject(error)
        if (!result?.secure_url || !result.public_id) {
          return reject(new Error('Cloudinary returned incomplete image metadata.'))
        }

        return resolve({ url: result.secure_url, publicId: result.public_id })
      },
    )

    stream.end(file.buffer)
  })

const uploadImagesToCloudinary = async (files, folder) => {
  if (!files.length) return []
  if (!isCloudinaryConfigured()) throw configurationError()

  const uploadedImages = []
  try {
    for (const file of files) {
      uploadedImages.push(await uploadSingleImage(file, folder))
    }
    return uploadedImages
  } catch (error) {
    try {
      await deleteCloudinaryImages(uploadedImages)
    } catch (cleanupError) {
      console.error('Cloudinary cleanup failed:', cleanupError.message)
    }
    throw error
  }
}

const cleanupCloudinaryImages = async (images) => {
  try {
    await deleteCloudinaryImages(images)
  } catch (error) {
    console.error('Cloudinary cleanup failed:', error.message)
  }
}

module.exports = {
  cleanupCloudinaryImages,
  deleteCloudinaryImages,
  isCloudinaryConfigured,
  uploadImagesToCloudinary,
}
