const ComplaintCounter = require('../models/ComplaintCounter')

const getNextComplaintId = async (year = new Date().getFullYear()) => {
  const counterId = `complaint-${year}`

  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const counter = await ComplaintCounter.findOneAndUpdate(
        { _id: counterId },
        { $inc: { sequence: 1 } },
        { returnDocument: 'after', upsert: true, setDefaultsOnInsert: true },
      )

      return `CP-${year}-${String(counter.sequence).padStart(6, '0')}`
    } catch (error) {
      if (error.code !== 11000 || attempt === 4) {
        throw error
      }
    }
  }

  throw new Error('Could not allocate a complaint ID.')
}

module.exports = { getNextComplaintId }
