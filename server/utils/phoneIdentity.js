const { createHmac } = require("crypto");

// Customers who sign in with WhatsApp have no email, but User.email is required and
// Shiprocket needs an email on every order. They get a stable placeholder address on a
// subdomain that receives no mail; order emails to it are skipped.
const PHONE_EMAIL_DOMAIN = "phone.theearthmitrafarmers.com";

// Accepts "9876543210", "+91 98765 43210", "919876543210"; returns "919876543210" or "".
function normalizeIndianMobile(input) {
  if (typeof input !== "string") return "";
  let digits = input.replace(/\D/g, "");
  if (digits.length === 12 && digits.startsWith("91")) digits = digits.slice(2);
  else if (digits.length === 11 && digits.startsWith("0")) digits = digits.slice(1);
  return /^[6-9]\d{9}$/.test(digits) ? `91${digits}` : "";
}

const displayPhone = (waPhone) => `+${waPhone}`;

function phonePlaceholderEmail(waPhone, secret = process.env.JWT_SECRET) {
  const id = createHmac("sha256", secret).update(`phone:${waPhone}`).digest("hex").slice(0, 24);
  return `wa-${id}@${PHONE_EMAIL_DOMAIN}`;
}

const isPhonePlaceholderEmail = (email) =>
  typeof email === "string" && email.toLowerCase().endsWith(`@${PHONE_EMAIL_DOMAIN}`);

module.exports = { PHONE_EMAIL_DOMAIN, normalizeIndianMobile, displayPhone, phonePlaceholderEmail, isPhonePlaceholderEmail };
