const mongoose = require('mongoose')

const publicAnnouncementSchema = new mongoose.Schema(
  {
    title: { type: String, trim: true, required: true, maxlength: 120 },
    message: { type: String, trim: true, required: true, maxlength: 1000 },
    language: { type: String, enum: ['en', 'ta'], default: 'en', required: true },
    isPublished: { type: Boolean, default: true, required: true },
    publishedAt: { type: Date, default: null },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
  },
  { timestamps: true },
)

publicAnnouncementSchema.index({ isPublished: 1, publishedAt: -1 })

module.exports = mongoose.model('PublicAnnouncement', publicAnnouncementSchema)
