const { createHmac, randomBytes, randomInt, timingSafeEqual } = require("crypto");
const DefaultUser = require("../models/User");
const DefaultPhoneOtp = require("../models/PhoneOtp");
const generateToken = require("../utils/generateToken");
const whatsapp = require("../services/whatsapp");
const { normalizeIndianMobile, displayPhone, phonePlaceholderEmail } = require("../utils/phoneIdentity");

const OTP_TTL_MS = 10 * 60 * 1000;
const OTP_RESEND_WAIT_MS = 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const SEND_WINDOW_MS = 60 * 60 * 1000;
const MAX_SENDS_PER_PHONE = 5;
const MAX_REQUESTS_PER_IP = 10;

const publicUser = (user) => ({
  _id: user._id, name: user.name, email: user.email, phone: user.phone || "", role: user.role, avatar: user.avatar,
});

function createPhoneOtpController({
  User = DefaultUser,
  PhoneOtp = DefaultPhoneOtp,
  sendOtp = whatsapp.sendOtp,
  isConfigured = () => Boolean(whatsapp.whatsappConfig()),
  issueToken = generateToken,
  now = () => Date.now(),
} = {}) {
  const ipRequests = new Map();
  const hashOtp = (phone, otp) => createHmac("sha256", process.env.JWT_SECRET).update(`wa:${phone}:${otp}`).digest("hex");

  const requestPhoneOtp = async (req, res) => {
    const phone = normalizeIndianMobile(req.body?.phone);
    if (!phone) return res.status(400).json({ message: "Enter a valid 10-digit Indian mobile number." });

    const nowMs = now();
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const recent = (ipRequests.get(ip) || []).filter((t) => nowMs - t < SEND_WINDOW_MS);
    if (recent.length >= MAX_REQUESTS_PER_IP) return res.status(429).json({ message: "Too many code requests. Try again later." });
    recent.push(nowMs);
    ipRequests.set(ip, recent);
    if (ipRequests.size > 5000) ipRequests.clear();

    if (!isConfigured() || !process.env.JWT_SECRET) {
      return res.status(503).json({ message: "WhatsApp sign-in is not available right now. Please use email." });
    }

    try {
      const existing = await User.findOne({ phone: displayPhone(phone) }).select("role");
      // WhatsApp OTP is a customer login method. Never send a code that could open an admin session.
      if (existing?.role === "admin") return res.json({ message: "If this number can sign in, a code has been sent on WhatsApp." });

      const current = new Date(nowMs);
      let record = await PhoneOtp.findOne({ phone });
      if (record && nowMs - record.lastSentAt.getTime() < OTP_RESEND_WAIT_MS) {
        return res.status(429).json({ message: "Please wait a minute before requesting another code." });
      }
      const windowExpired = !record || nowMs - record.windowStart.getTime() >= SEND_WINDOW_MS;
      if (record && !windowExpired && record.sendCount >= MAX_SENDS_PER_PHONE) {
        return res.status(429).json({ message: "Too many codes for this number. Try again in an hour or use email." });
      }

      const otp = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const fields = {
        codeHash: hashOtp(phone, otp),
        expiresAt: new Date(nowMs + OTP_TTL_MS),
        lastSentAt: current,
        attempts: 0,
        windowStart: windowExpired ? current : record.windowStart,
        sendCount: windowExpired ? 1 : record.sendCount + 1,
      };
      if (record) {
        Object.assign(record, fields);
        await record.save();
      } else {
        try {
          record = await PhoneOtp.create({ phone, ...fields });
        } catch (error) {
          if (error.code !== 11000) throw error;
          return res.status(429).json({ message: "Please wait a minute before requesting another code." });
        }
      }

      try {
        await sendOtp(phone, otp);
      } catch (error) {
        // Let the customer retry straight away; the failed send does not count.
        await PhoneOtp.updateOne({ phone }, { $set: { lastSentAt: new Date(0), expiresAt: new Date(0) }, $inc: { sendCount: -1 } });
        console.error("WhatsApp OTP delivery failed:", error.message);
        return res.status(502).json({ message: "Could not send the WhatsApp code. Check the number or use email." });
      }
      return res.json({ message: "If this number can sign in, a code has been sent on WhatsApp." });
    } catch (error) {
      console.error("WhatsApp OTP request failed:", error.message);
      return res.status(500).json({ message: "Unable to send a sign-in code right now." });
    }
  };

  const verifyPhoneOtp = async (req, res) => {
    const phone = normalizeIndianMobile(req.body?.phone);
    const otp = typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
    if (!phone || !/^\d{6}$/.test(otp)) return res.status(400).json({ message: "Enter a valid mobile number and six-digit code." });

    try {
      const record = await PhoneOtp.findOne({ phone }).select("+codeHash");
      if (!record || record.expiresAt.getTime() <= now() || record.attempts >= OTP_MAX_ATTEMPTS) {
        return res.status(401).json({ message: "That code is invalid or expired. Request a new code." });
      }
      const submitted = Buffer.from(hashOtp(phone, otp), "hex");
      const stored = Buffer.from(record.codeHash, "hex");
      if (submitted.length !== stored.length || !timingSafeEqual(submitted, stored)) {
        record.attempts += 1;
        await record.save();
        return res.status(401).json({ message: "That code is invalid or expired. Request a new code." });
      }

      const shownPhone = displayPhone(phone);
      let user = await User.findOne({ phone: shownPhone });
      if (user?.role === "admin") {
        await PhoneOtp.deleteOne({ phone });
        return res.status(403).json({ message: "Use the admin sign-in page to access this account." });
      }
      if (!user) {
        const email = phonePlaceholderEmail(phone);
        try {
          user = await User.create({
            name: "Customer", email, phone: shownPhone, password: randomBytes(32).toString("hex"), role: "user",
          });
        } catch (error) {
          if (error.code !== 11000) throw error;
          user = await User.findOne({ email });
        }
      }
      if (!user || user.role !== "user") return res.status(401).json({ message: "Unable to sign in with this number." });

      await PhoneOtp.deleteOne({ phone });
      issueToken(res, user._id);
      return res.json(publicUser(user));
    } catch (error) {
      console.error("WhatsApp OTP verification failed:", error.message);
      return res.status(500).json({ message: "Unable to verify the code right now." });
    }
  };

  return { requestPhoneOtp, verifyPhoneOtp };
}

module.exports = { createPhoneOtpController, ...createPhoneOtpController() };
