const mongoose = require('mongoose')

const notificationSchema = new mongoose.Schema(
  {
    recipient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    type: {
      type: String,
      enum: [
        'complaint_submitted',
        'complaint_assigned',
        'complaint_accepted',
        'complaint_status_updated',
        'complaint_awaiting_verification',
        'complaint_resolved',
        'complaint_rejected',
        'complaint_reopened',
        'admin_announcement',
      ],
      required: true,
    },
    title: { type: String, trim: true, required: true, maxlength: 120 },
    message: { type: String, trim: true, required: true, maxlength: 500 },
    complaint: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Complaint',
      default: null,
    },
    complaintId: { type: String, trim: true, default: '' },
    status: { type: String, trim: true, default: '' },
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
)

notificationSchema.index({ recipient: 1, createdAt: -1 })
notificationSchema.index({ recipient: 1, readAt: 1, createdAt: -1 })

module.exports = mongoose.model('Notification', notificationSchema)
