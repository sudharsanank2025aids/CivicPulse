const errorHandler = (error, req, res, next) => {
  if (res.headersSent) {
    return next(error)
  }

  if (error.code === 'LIMIT_FILE_SIZE') {
    error.statusCode = 413
    error.message = 'Each image must be 5 MB or smaller.'
  } else if (error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE') {
    error.statusCode = 400
    error.message = 'Upload no more than 5 images in the images field.'
  } else if (error.code === 'LIMIT_FIELD_COUNT' || error.code === 'LIMIT_PART_COUNT') {
    error.statusCode = 400
    error.message = 'The upload contains too many form fields or files.'
  } else if (error.code === 'LIMIT_FIELD_VALUE') {
    error.statusCode = 400
    error.message = 'A text field in the upload is too large.'
  }

  const statusCode =
    Number.isInteger(error.statusCode) && error.statusCode >= 400 && error.statusCode < 600
      ? error.statusCode
      : 500

  if (statusCode >= 500) {
    if (error.name === 'GeminiServiceError') {
      console.warn('CivicPulse AI service error:', error.code)
    } else {
      console.error('CivicPulse API error:', error)
    }
  }

  return res.status(statusCode).json({
    message:
      statusCode >= 500 && statusCode !== 503
        ? 'An unexpected server error occurred.'
        : error.message,
  })
}

module.exports = errorHandler
