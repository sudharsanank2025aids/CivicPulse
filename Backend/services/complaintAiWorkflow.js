const { GeminiServiceError } = require('./geminiClient')
const { analyzeComplaint } = require('./complaintAnalysis')

const runComplaintAnalysis = async (complaint) => {
  complaint.aiAnalysis.status = 'pending'
  complaint.aiAnalysis.failureCode = ''
  await complaint.save()

  try {
    const result = await analyzeComplaint(complaint)
    complaint.aiAnalysis.set({
      ...result,
      status: 'completed',
      generatedAt: new Date(),
      failureCode: '',
      reviewedBy: null,
      reviewedAt: null,
      reviewNotes: '',
      reviewedCategory: null,
      reviewedPriority: null,
      reviewedDepartment: '',
    })
  } catch (error) {
    complaint.aiAnalysis.status = 'failed'
    complaint.aiAnalysis.failureCode =
      error instanceof GeminiServiceError ? error.code : 'AI_ANALYSIS_FAILED'
    if (!(error instanceof GeminiServiceError)) {
      console.error('Complaint AI analysis failed:', error.name || 'UnknownError')
    }
  }
  await complaint.save()
  return complaint
}

module.exports = { runComplaintAnalysis }
