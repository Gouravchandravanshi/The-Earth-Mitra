const mongoose = require("mongoose");

// One pending WhatsApp sign-in code per phone. Only an HMAC of the code is stored.
const phoneOtpSchema = new mongoose.Schema({
  phone: { type: String, required: true, unique: true, trim: true },
  codeHash: { type: String, required: true, select: false },
  expiresAt: { type: Date, required: true },
  lastSentAt: { type: Date, required: true },
  attempts: { type: Number, default: 0 },
  // Hourly send cap per phone, so one number cannot run up WhatsApp charges.
  windowStart: { type: Date, required: true },
  sendCount: { type: Number, default: 0 },
}, { timestamps: true });

// Remove stale records a day after the last send.
phoneOtpSchema.index({ lastSentAt: 1 }, { expireAfterSeconds: 24 * 60 * 60 });

module.exports = mongoose.model("PhoneOtp", phoneOtpSchema);
