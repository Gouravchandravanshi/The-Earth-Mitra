const mongoose = require("mongoose");

// One document per page the storefront shows (or product button click). No IP
// address is stored: visitors are counted by a random id kept in their browser.
// For signed-in customers the account is linked so the admin sees who it was.
const pageViewSchema = new mongoose.Schema({
  // pageview = a page was opened; add_to_cart / buy_now = product button clicks.
  type: { type: String, enum: ["pageview", "add_to_cart", "buy_now"], default: "pageview" },
  path: { type: String, required: true, maxlength: 300 },
  // Product slug for product pages and product clicks; empty otherwise.
  product: { type: String, default: "", maxlength: 200 },
  visitorId: { type: String, required: true, maxlength: 64 },
  sessionId: { type: String, required: true, maxlength: 64 },
  referrer: { type: String, default: "", maxlength: 200 },
  // Set only when the visitor is signed in to their customer account.
  user: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  // Campaign tags from links like ?utm_source=instagram&utm_campaign=diwali
  utmSource: { type: String, default: "", maxlength: 100 },
  utmMedium: { type: String, default: "", maxlength: 100 },
  utmCampaign: { type: String, default: "", maxlength: 100 },
  device: { type: String, enum: ["mobile", "tablet", "desktop"], default: "desktop" },
  browser: { type: String, default: "Other", maxlength: 40 },
  createdAt: { type: Date, default: Date.now },
}, { versionKey: false });

// Keep about 13 months of history so the collection does not grow forever.
pageViewSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 400 });
pageViewSchema.index({ createdAt: -1, visitorId: 1 });
pageViewSchema.index({ product: 1, createdAt: -1 });
pageViewSchema.index({ visitorId: 1, createdAt: -1 });

module.exports = mongoose.model("PageView", pageViewSchema);
