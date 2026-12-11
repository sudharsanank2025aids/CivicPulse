const mongoose = require('mongoose')

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },
    password: {
      type: String,
      required: true,
      select: false,
    },
    role: {
      type: String,
      enum: ['citizen', 'admin', 'officer'],
      default: 'citizen',
      required: true,
    },
    preferredLanguage: {
      type: String,
      enum: ['en', 'ta'],
      default: 'en',
      required: true,
    },
    isActive: {
      type: Boolean,
      default: true,
      required: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    sessionVersion: {
      type: Number,
      default: 0,
      select: false,
    },
  },
  { timestamps: true },
)

module.exports = mongoose.model('User', userSchema)
