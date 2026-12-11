const path = require('node:path')
const multer = require('multer')

const MAX_IMAGE_SIZE = 5 * 1024 * 1024
const MAX_IMAGES = 5
const MIME_TYPES_BY_EXTENSION = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
}

const getActualImageType = (buffer) => {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return 'image/jpeg'
  }

  if (
    buffer.length >= 8 &&
    buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  ) {
    return 'image/png'
  }

  if (
    buffer.length >= 12 &&
    buffer.toString('ascii', 0, 4) === 'RIFF' &&
    buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'image/webp'
  }

  return null
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_IMAGE_SIZE,
    files: MAX_IMAGES,
    fieldSize: 64 * 1024,
    fields: 12,
    parts: MAX_IMAGES + 12,
  },
  fileFilter: (req, file, callback) => {
    const extension = path.extname(file.originalname).toLowerCase()
    if (MIME_TYPES_BY_EXTENSION[extension] !== file.mimetype) {
      const error = new Error('Upload JPEG, PNG, or WEBP images only.')
      error.statusCode = 400
      return callback(error)
    }

    return callback(null, true)
  },
}).array('images', MAX_IMAGES)

const complaintImageUpload = (req, res, next) => {
  upload(req, res, (error) => {
    if (error) return next(error)

    const invalidFile = (req.files || []).find(
      (file) => getActualImageType(file.buffer) !== file.mimetype,
    )
    if (invalidFile) {
      const invalidImage = new Error(
        'The uploaded file content does not match a supported image format.',
      )
      invalidImage.statusCode = 400
      return next(invalidImage)
    }

    return next()
  })
}

module.exports = { complaintImageUpload, MAX_IMAGES, MAX_IMAGE_SIZE }
