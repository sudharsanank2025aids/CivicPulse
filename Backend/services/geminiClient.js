const { GoogleGenAI } = require('@google/genai')

class GeminiServiceError extends Error {
  constructor(message, statusCode = 503, code = 'GEMINI_UNAVAILABLE', retryAfterSeconds = null) {
    super(message)
    this.name = 'GeminiServiceError'
    this.statusCode = statusCode
    this.code = code
    this.retryAfterSeconds = retryAfterSeconds
  }
}

const getGeminiClient = () => {
  if (!process.env.GEMINI_API_KEY) {
    throw new GeminiServiceError(
      'AI features are unavailable. Configure GEMINI_API_KEY on the server.',
      503,
      'GEMINI_NOT_CONFIGURED',
    )
  }
  if (!process.env.GEMINI_MODEL?.trim()) {
    throw new GeminiServiceError(
      'AI features are unavailable. Configure GEMINI_MODEL on the server.',
      503,
      'GEMINI_MODEL_NOT_CONFIGURED',
    )
  }

  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { timeout: 30000 },
  })
}

const getGeminiModel = () => process.env.GEMINI_MODEL.trim()

const getRetryAfterSeconds = (message) => {
  const match = String(message || '').match(
    /Please retry in (?:(\d+)h)?(?:(\d+)m)?([0-9]+(?:\.[0-9]+)?s)/i,
  )
  if (!match) return null
  const hours = Number(match[1] || 0)
  const minutes = Number(match[2] || 0)
  const seconds = Number(match[3].replace(/s$/i, ''))
  const totalSeconds = hours * 3600 + minutes * 60 + seconds
  return Number.isFinite(totalSeconds) ? Math.ceil(totalSeconds) : null
}

const getProviderCode = (error) => {
  const providerStatus = String(error.message || '').match(/"status":"([^"]+)"/i)
  return providerStatus?.[1] || error.code || error.name || 'UNKNOWN'
}

const getProviderErrorDetails = (error) => {
  const message = String(error.message || '')
  const isInvalidApiKey =
    error.status === 400 &&
    /API key not valid|API_KEY_INVALID/i.test(message)
  const isUnsupportedModel =
    error.status === 404 &&
    /model.*(not found|not supported|unsupported)|not found.*model/i.test(message)
  const isQuotaExhausted =
    error.status === 429 &&
    /quota exceeded|quota exhausted|free.?tier|generate_requests_per_day|generate_content_free_tier_requests/i.test(message)

  if (isInvalidApiKey) {
    return {
      code: 'GEMINI_INVALID_CREDENTIALS',
      message: 'AI service credentials are invalid. Check the server-side Gemini configuration.',
      retryAfterSeconds: null,
    }
  }
  if (isUnsupportedModel) {
    return {
      code: 'GEMINI_MODEL_UNAVAILABLE',
      message: 'The configured Gemini model is unavailable. Check the server-side model configuration.',
      retryAfterSeconds: null,
    }
  }
  if (isQuotaExhausted) {
    return {
      code: 'GEMINI_QUOTA_EXHAUSTED',
      message: 'AI service quota has been exhausted. Please retry after the current quota resets.',
      retryAfterSeconds: getRetryAfterSeconds(message),
    }
  }
  if (error.status === 429) {
    return {
      code: 'GEMINI_RATE_LIMITED',
      message: 'AI service is temporarily rate limited. Please try again later.',
      retryAfterSeconds: getRetryAfterSeconds(message),
    }
  }
  if (error.status === 408 || error.status === 504 || error.code === 'ETIMEDOUT') {
    return {
      code: 'GEMINI_TIMEOUT',
      message: 'AI service timed out. Please try again later.',
      retryAfterSeconds: null,
    }
  }
  return {
    code: 'GEMINI_REQUEST_FAILED',
    message: 'Gemini analysis is temporarily unavailable. Please try again later.',
    retryAfterSeconds: null,
  }
}

const generateJson = async (contents, clientFactory = getGeminiClient, generationConfig = {}) => {
  const client = clientFactory()
  try {
    const response = await client.models.generateContent({
      model: getGeminiModel(),
      contents,
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2,
        ...generationConfig,
      },
    })
    if (!response.text) {
      throw new GeminiServiceError(
        'Gemini returned an empty analysis. Please try again.',
        502,
        'GEMINI_EMPTY_RESPONSE',
      )
    }
    return response.text
  } catch (error) {
    if (error instanceof GeminiServiceError) throw error
    const providerStatus = Number.isInteger(error.status) ? error.status : null
    const details = getProviderErrorDetails(error)
    console.warn('CivicPulse Gemini provider error:', {
      status: providerStatus,
      code: getProviderCode(error),
      classification: details.code,
      message: details.message,
    })
    throw new GeminiServiceError(
      details.message,
      503,
      details.code,
      details.retryAfterSeconds,
    )
  }
}

module.exports = { GeminiServiceError, generateJson }
