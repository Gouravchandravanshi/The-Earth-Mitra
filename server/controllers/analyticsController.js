const PageView = require("../models/PageView");
const Product = require("../models/Product");
const Order = require("../models/Order");

const TIMEZONE = "Asia/Kolkata";
const BOT_PATTERN = /bot|crawl|spider|slurp|preview|facebookexternalhit|headless|lighthouse|monitor|curl|wget|python|axios|node-fetch/i;
const ID_PATTERN = /^[a-zA-Z0-9-]{8,64}$/;

// A small per-IP limit so a single client cannot flood the collection.
const hits = new Map();
const RATE_WINDOW_MS = 60 * 1000;
const RATE_LIMIT = 120;
function rateLimited(ip) {
  const now = Date.now();
  const entry = hits.get(ip);
  if (!entry || now - entry.start > RATE_WINDOW_MS) {
    hits.set(ip, { start: now, count: 1 });
    if (hits.size > 10000) hits.clear();
    return false;
  }
  entry.count += 1;
  return entry.count > RATE_LIMIT;
}

function deviceFrom(ua) {
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) return "tablet";
  if (/mobi|iphone|ipod|android|blackberry|opera mini|iemobile/i.test(ua)) return "mobile";
  return "desktop";
}

function browserFrom(ua) {
  if (/edg\//i.test(ua)) return "Edge";
  if (/opr\/|opera/i.test(ua)) return "Opera";
  if (/samsungbrowser/i.test(ua)) return "Samsung Internet";
  if (/instagram/i.test(ua)) return "Instagram";
  if (/fban|fbav/i.test(ua)) return "Facebook";
  if (/chrome|crios/i.test(ua)) return "Chrome";
  if (/firefox|fxios/i.test(ua)) return "Firefox";
  if (/safari/i.test(ua)) return "Safari";
  return "Other";
}

function referrerHost(value, ownHost) {
  if (!value) return "";
  try {
    const host = new URL(value).hostname.replace(/^www\./, "");
    return host && host !== ownHost ? host.slice(0, 200) : "";
  } catch {
    return "";
  }
}

function cleanPath(value) {
  const path = String(value || "").split(/[?#]/)[0].trim();
  if (!path.startsWith("/")) return null;
  return path.slice(0, 300);
}

const EVENT_TYPES = new Set(["pageview", "add_to_cart", "buy_now"]);
const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{0,199}$/;

// Product detail pages live at /products/:slug.
function productFromPath(path) {
  const match = /^\/products\/([^/]+)\/?$/.exec(path || "");
  if (!match) return "";
  let slug = "";
  try { slug = decodeURIComponent(match[1]).toLowerCase(); } catch { return ""; }
  return SLUG_PATTERN.test(slug) ? slug : "";
}

const trackPageView = async (req, res) => {
  const ua = String(req.get("user-agent") || "");
  const { path, visitorId, sessionId, referrer } = req.body || {};
  const type = req.body?.type || "pageview";
  const cleanedPath = cleanPath(path);
  if (!ua || BOT_PATTERN.test(ua)) return res.status(204).end();
  const validId = (value) => typeof value === "string" && ID_PATTERN.test(value);
  if (!EVENT_TYPES.has(type) || !cleanedPath || !validId(visitorId) || !validId(sessionId)) {
    return res.status(400).json({ message: "Invalid page view" });
  }
  const requestedProduct = String(req.body?.product || "").toLowerCase();
  const product = type === "pageview"
    ? productFromPath(cleanedPath)
    : (SLUG_PATTERN.test(requestedProduct) ? requestedProduct : "");
  if (type !== "pageview" && !product) return res.status(400).json({ message: "Invalid product event" });
  // Render sits behind a proxy, so req.ip is the proxy; use the forwarded client IP for this limit only.
  const clientIp = String(req.get("x-forwarded-for") || "").split(",")[0].trim() || req.ip;
  if (rateLimited(clientIp)) return res.status(429).json({ message: "Too many requests" });

  let ownHost = "";
  try { ownHost = new URL(req.get("origin") || "").hostname.replace(/^www\./, ""); } catch { /* no origin header */ }

  try {
    await PageView.create({
      type,
      product,
      path: cleanedPath,
      visitorId,
      sessionId,
      referrer: referrerHost(referrer, ownHost),
      device: deviceFrom(ua),
      browser: browserFrom(ua),
    });
    return res.status(204).end();
  } catch {
    return res.status(500).json({ message: "Could not record page view" });
  }
};

const ALLOWED_RANGES = new Set([1, 7, 30, 90, 365]);

function summaryPipeline() {
  return [
    {
      $facet: {
        views: [{ $count: "n" }],
        visitors: [{ $group: { _id: "$visitorId" } }, { $count: "n" }],
        sessions: [
          { $group: { _id: "$sessionId", views: { $sum: 1 } } },
          { $group: { _id: null, sessions: { $sum: 1 }, bounces: { $sum: { $cond: [{ $eq: ["$views", 1] }, 1, 0] } } } },
        ],
      },
    },
  ];
}

function readSummary(result) {
  const facet = result[0] || {};
  const pageViews = facet.views?.[0]?.n || 0;
  const uniqueVisitors = facet.visitors?.[0]?.n || 0;
  const sessions = facet.sessions?.[0]?.sessions || 0;
  const bounces = facet.sessions?.[0]?.bounces || 0;
  return {
    pageViews,
    uniqueVisitors,
    sessions,
    pagesPerSession: sessions ? Math.round((pageViews / sessions) * 10) / 10 : 0,
    bounceRate: sessions ? Math.round((bounces / sessions) * 100) : 0,
  };
}

function dayKey(date) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIMEZONE, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
}

const getAnalytics = async (req, res) => {
  const days = ALLOWED_RANGES.has(Number(req.query.days)) ? Number(req.query.days) : 30;
  const now = new Date();
  const since = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
  const previousSince = new Date(since.getTime() - days * 24 * 60 * 60 * 1000);
  const liveSince = new Date(now.getTime() - 5 * 60 * 1000);
  // Older records have no type field; they are all page views.
  const PAGEVIEWS = { type: { $in: [null, "pageview"] } };
  const inRange = { createdAt: { $gte: since }, ...PAGEVIEWS };

  try {
    const [current, previous, daily, topPages, topReferrers, devices, browsers, live] = await Promise.all([
      PageView.aggregate([{ $match: inRange }, ...summaryPipeline()]),
      PageView.aggregate([{ $match: { createdAt: { $gte: previousSince, $lt: since }, ...PAGEVIEWS } }, ...summaryPipeline()]),
      PageView.aggregate([
        { $match: inRange },
        { $group: { _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt", timezone: TIMEZONE } }, views: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { views: 1, visitors: { $size: "$visitors" } } },
      ]),
      PageView.aggregate([
        { $match: inRange },
        { $group: { _id: "$path", views: { $sum: 1 }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { views: 1, visitors: { $size: "$visitors" } } },
        { $sort: { views: -1 } }, { $limit: 10 },
      ]),
      PageView.aggregate([
        { $match: inRange },
        { $group: { _id: { $cond: [{ $eq: ["$referrer", ""] }, "Direct / none", "$referrer"] }, visitors: { $addToSet: "$visitorId" } } },
        { $project: { visitors: { $size: "$visitors" } } },
        { $sort: { visitors: -1 } }, { $limit: 8 },
      ]),
      PageView.aggregate([
        { $match: inRange },
        { $group: { _id: "$device", visitors: { $addToSet: "$visitorId" } } },
        { $project: { visitors: { $size: "$visitors" } } },
        { $sort: { visitors: -1 } },
      ]),
      PageView.aggregate([
        { $match: inRange },
        { $group: { _id: "$browser", visitors: { $addToSet: "$visitorId" } } },
        { $project: { visitors: { $size: "$visitors" } } },
        { $sort: { visitors: -1 } }, { $limit: 6 },
      ]),
      PageView.distinct("visitorId", { createdAt: { $gte: liveSince } }),
    ]);
    const products = await productStats(since);

    // Fill days with no traffic so the chart has no gaps.
    const byDay = new Map(daily.map((d) => [d._id, d]));
    const series = [];
    const seriesDays = days === 1 ? 1 : days;
    for (let i = seriesDays - 1; i >= 0; i -= 1) {
      const key = dayKey(new Date(now.getTime() - i * 24 * 60 * 60 * 1000));
      const entry = byDay.get(key);
      series.push({ date: key, views: entry?.views || 0, visitors: entry?.visitors || 0 });
    }

    return res.json({
      days,
      summary: readSummary(current),
      previous: readSummary(previous),
      liveVisitors: live.length,
      daily: series,
      topPages: topPages.map((p) => ({ path: p._id, views: p.views, visitors: p.visitors })),
      topReferrers: topReferrers.map((r) => ({ source: r._id, visitors: r.visitors })),
      devices: devices.map((d) => ({ device: d._id, visitors: d.visitors })),
      browsers: browsers.map((b) => ({ browser: b._id, visitors: b.visitors })),
      products,
    });
  } catch {
    return res.status(500).json({ message: "Unable to retrieve traffic analytics" });
  }
};

// Per-product funnel: page views -> add to cart / buy now clicks -> orders.
async function productStats(since) {
  const [events, sales, catalog] = await Promise.all([
    PageView.aggregate([
      { $match: { createdAt: { $gte: since }, product: { $nin: [null, ""] } } },
      { $group: {
        _id: "$product",
        views: { $sum: { $cond: [{ $in: [{ $ifNull: ["$type", "pageview"] }, ["pageview"]] }, 1, 0] } },
        addToCart: { $sum: { $cond: [{ $eq: ["$type", "add_to_cart"] }, 1, 0] } },
        buyNow: { $sum: { $cond: [{ $eq: ["$type", "buy_now"] }, 1, 0] } },
        viewers: { $addToSet: { $cond: [{ $in: [{ $ifNull: ["$type", "pageview"] }, ["pageview"]] }, "$visitorId", "$$REMOVE"] } },
      } },
      { $project: { views: 1, addToCart: 1, buyNow: 1, visitors: { $size: "$viewers" } } },
    ]),
    // Orders that are paid online or cash-on-delivery, and not cancelled.
    Order.aggregate([
      { $match: { createdAt: { $gte: since }, status: { $ne: "cancelled" }, $or: [{ "paymentInfo.status": "paid" }, { paymentMethod: "COD" }] } },
      { $unwind: "$items" },
      { $group: { _id: { product: "$items.product", order: "$_id" }, units: { $sum: "$items.qty" }, revenue: { $sum: { $multiply: [{ $ifNull: ["$items.price", 0] }, "$items.qty"] } } } },
      { $group: { _id: "$_id.product", orders: { $sum: 1 }, units: { $sum: "$units" }, revenue: { $sum: "$revenue" } } },
    ]),
    Product.find().select("name slug price stock images gallery").limit(1000).lean(),
  ]);

  const eventsBySlug = new Map(events.map((e) => [e._id, e]));
  const salesById = new Map(sales.map((s) => [String(s._id), s]));
  const rows = catalog.map((p) => {
    const e = eventsBySlug.get(p.slug) || {};
    const s = salesById.get(String(p._id)) || {};
    const views = e.views || 0;
    const cartClicks = (e.addToCart || 0);
    const orders = s.orders || 0;
    return {
      id: String(p._id),
      name: p.name,
      slug: p.slug,
      image: (p.gallery?.find((i) => i?.url) || p.images?.find((i) => i?.url))?.url || "",
      stock: p.stock ?? null,
      views,
      visitors: e.visitors || 0,
      addToCart: cartClicks,
      buyNow: e.buyNow || 0,
      orders,
      units: s.units || 0,
      revenue: Math.round(s.revenue || 0),
      cartRate: views ? Math.round((cartClicks / views) * 1000) / 10 : 0,
      conversionRate: e.visitors ? Math.round((orders / e.visitors) * 1000) / 10 : 0,
    };
  });
  return rows.sort((a, b) => b.views - a.views || b.orders - a.orders || a.name.localeCompare(b.name));
}

module.exports = { productFromPath, trackPageView, getAnalytics, deviceFrom, browserFrom, referrerHost, cleanPath };
