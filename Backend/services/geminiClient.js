const { GoogleGenAI } = require('@google/genai')

class GeminiServiceError extends Error {
  constructor(message, statusCode = 503, code = 'GEMINI_UNAVAILABLE') {
    super(message)
    this.name = 'GeminiServiceError'
    this.statusCode = statusCode
    this.code = code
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
    const statusCode = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
      ? 502
      : 503
    const code = error.status === 429 ? 'GEMINI_RATE_LIMITED' : 'GEMINI_REQUEST_FAILED'
    throw new GeminiServiceError(
      error.status === 429
        ? 'AI analysis is temporarily rate limited. Please try again later.'
        : 'Gemini analysis is temporarily unavailable. Please try again later.',
      statusCode,
      code,
    )
  }
}

module.exports = { GeminiServiceError, generateJson }
