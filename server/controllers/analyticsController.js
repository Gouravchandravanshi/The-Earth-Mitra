const PageView = require("../models/PageView");
const Product = require("../models/Product");
const Order = require("../models/Order");
const User = require("../models/User");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");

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

// Role lookups are cached briefly so signed-in browsing costs ~1 DB read per user per 10 min.
const roleCache = new Map();
const ROLE_TTL_MS = 10 * 60 * 1000;
async function signedInCustomer(req) {
  const token = req.cookies?.token;
  if (!token || !process.env.JWT_SECRET) return { userId: null, isAdmin: false };
  let id;
  try { id = jwt.verify(token, process.env.JWT_SECRET)?.id; } catch { return { userId: null, isAdmin: false }; }
  if (!mongoose.isValidObjectId(id)) return { userId: null, isAdmin: false };
  const cached = roleCache.get(id);
  let role = cached && Date.now() - cached.at < ROLE_TTL_MS ? cached.role : undefined;
  if (role === undefined) {
    const user = await User.findById(id).select("role").lean();
    role = user?.role || null;
    if (roleCache.size > 5000) roleCache.clear();
    roleCache.set(id, { role, at: Date.now() });
  }
  if (!role) return { userId: null, isAdmin: false };
  return { userId: role === "admin" ? null : id, isAdmin: role === "admin" };
}

function cleanTag(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9 _.\-]/g, "").slice(0, 100);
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
    const { userId, isAdmin } = await signedInCustomer(req);
    // The store owner's own browsing should not inflate the numbers.
    if (isAdmin) return res.status(204).end();
    const utm = req.body?.utm || {};
    await PageView.create({
      type,
      user: userId,
      utmSource: cleanTag(utm.source),
      utmMedium: cleanTag(utm.medium),
      utmCampaign: cleanTag(utm.campaign),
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
    const [products, extra] = await Promise.all([productStats(since), extraStats(since, liveSince, inRange)]);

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
      ...extra,
    });
  } catch {
    return res.status(500).json({ message: "Unable to retrieve traffic analytics" });
  }
};

const qualifyingOrders = (since) => ({
  createdAt: { $gte: since },
  status: { $ne: "cancelled" },
  $or: [{ "paymentInfo.status": "paid" }, { paymentMethod: "COD" }],
});

// Deeper metrics for the Analytics page.
async function extraStats(since, liveSince, inRange) {
  const allInRange = { createdAt: { $gte: since } };
  const [rangeVisitors, sessionStats, hourly, weekday, landing, campaigns, funnel, orders, livePages, customers] = await Promise.all([
    PageView.distinct("visitorId", inRange),
    PageView.aggregate([
      { $match: allInRange },
      { $group: { _id: "$sessionId", start: { $min: "$createdAt" }, end: { $max: "$createdAt" } } },
      { $group: { _id: null, avgMs: { $avg: { $subtract: ["$end", "$start"] } } } },
    ]),
    PageView.aggregate([
      { $match: inRange },
      { $group: { _id: { $hour: { date: "$createdAt", timezone: TIMEZONE } }, views: { $sum: 1 } } },
    ]),
    PageView.aggregate([
      { $match: inRange },
      { $group: { _id: { $dayOfWeek: { date: "$createdAt", timezone: TIMEZONE } }, views: { $sum: 1 } } },
    ]),
    PageView.aggregate([
      { $match: inRange },
      { $sort: { createdAt: 1 } },
      { $group: { _id: "$sessionId", path: { $first: "$path" } } },
      { $group: { _id: "$path", sessions: { $sum: 1 } } },
      { $sort: { sessions: -1 } }, { $limit: 10 },
    ]),
    PageView.aggregate([
      { $match: { ...inRange, utmSource: { $nin: [null, ""] } } },
      { $group: { _id: { source: "$utmSource", medium: "$utmMedium", campaign: "$utmCampaign" }, visitors: { $addToSet: "$visitorId" }, views: { $sum: 1 } } },
      { $project: { views: 1, visitors: { $size: "$visitors" } } },
      { $sort: { visitors: -1 } }, { $limit: 15 },
    ]),
    PageView.aggregate([
      { $match: allInRange },
      { $group: {
        _id: "$sessionId",
        product: { $max: { $cond: [{ $and: [{ $ne: [{ $ifNull: ["$product", ""] }, ""] }, { $in: [{ $ifNull: ["$type", "pageview"] }, ["pageview"]] }] }, 1, 0] } },
        cart: { $max: { $cond: [{ $in: ["$type", ["add_to_cart", "buy_now"]] }, 1, 0] } },
        checkout: { $max: { $cond: [{ $eq: ["$path", "/checkout"] }, 1, 0] } },
      } },
      { $group: { _id: null, sessions: { $sum: 1 }, product: { $sum: "$product" }, cart: { $sum: "$cart" }, checkout: { $sum: "$checkout" } } },
    ]),
    Order.countDocuments(qualifyingOrders(since)),
    PageView.aggregate([
      { $match: { createdAt: { $gte: liveSince }, type: { $in: [null, "pageview"] } } },
      { $sort: { createdAt: -1 } },
      { $group: { _id: "$visitorId", path: { $first: "$path" } } },
      { $group: { _id: "$path", visitors: { $sum: 1 } } },
      { $sort: { visitors: -1 } }, { $limit: 10 },
    ]),
    PageView.distinct("user", { ...allInRange, user: { $ne: null } }),
  ]);

  const returning = rangeVisitors.length
    ? (await PageView.aggregate([
      { $match: { createdAt: { $lt: since }, visitorId: { $in: rangeVisitors.slice(0, 50000) } } },
      { $group: { _id: "$visitorId" } }, { $count: "n" },
    ]))[0]?.n || 0
    : 0;
  const hourMap = new Map(hourly.map((h) => [h._id, h.views]));
  const dayMap = new Map(weekday.map((d) => [d._id, d.views]));
  const f = funnel[0] || {};
  return {
    newVisitors: rangeVisitors.length - returning,
    returningVisitors: returning,
    signedInCustomers: customers.length,
    avgSessionSeconds: Math.round((sessionStats[0]?.avgMs || 0) / 1000),
    hourly: Array.from({ length: 24 }, (_, hour) => ({ hour, views: hourMap.get(hour) || 0 })),
    weekday: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day, i) => ({ day, views: dayMap.get(i + 1) || 0 })),
    landingPages: landing.map((l) => ({ path: l._id, sessions: l.sessions })),
    campaigns: campaigns.map((c) => ({ ...c._id, visitors: c.visitors, views: c.views })),
    funnel: [
      { step: "Visited the site", sessions: f.sessions || 0 },
      { step: "Viewed a product", sessions: f.product || 0 },
      { step: "Added to cart / Buy now", sessions: f.cart || 0 },
      { step: "Reached checkout", sessions: f.checkout || 0 },
      { step: "Placed an order", sessions: orders },
    ],
    livePages: livePages.map((l) => ({ path: l._id, visitors: l.visitors })),
  };
}

// Recent visitors, newest first. Signed-in customers show their name.
const getVisitors = async (req, res) => {
  const days = ALLOWED_RANGES.has(Number(req.query.days)) ? Number(req.query.days) : 30;
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const onlyCustomers = req.query.filter === "customers";
  try {
    const match = { createdAt: { $gte: since }, ...(onlyCustomers ? { user: { $ne: null } } : {}) };
    const groups = await PageView.aggregate([
      { $match: match },
      { $sort: { createdAt: 1 } },
      { $group: {
        _id: "$visitorId",
        firstSeen: { $first: "$createdAt" },
        lastSeen: { $last: "$createdAt" },
        lastPath: { $last: "$path" },
        views: { $sum: { $cond: [{ $in: [{ $ifNull: ["$type", "pageview"] }, ["pageview"]] }, 1, 0] } },
        cartClicks: { $sum: { $cond: [{ $in: ["$type", ["add_to_cart", "buy_now"]] }, 1, 0] } },
        products: { $addToSet: { $cond: [{ $ne: [{ $ifNull: ["$product", ""] }, ""] }, "$product", "$$REMOVE"] } },
        sessions: { $addToSet: "$sessionId" },
        users: { $addToSet: "$user" },
        device: { $last: "$device" },
        browser: { $last: "$browser" },
        referrers: { $addToSet: "$referrer" },
        utm: { $addToSet: "$utmSource" },
      } },
      { $sort: { lastSeen: -1 } },
      { $limit: 200 },
    ]);
    const userIds = [...new Set(groups.flatMap((g) => g.users.filter(Boolean).map(String)))];
    const users = userIds.length ? await User.find({ _id: { $in: userIds } }).select("name email phone").lean() : [];
    const userById = new Map(users.map((u) => [String(u._id), u]));
    return res.json({
      days,
      visitors: groups.map((g) => {
        const user = g.users.filter(Boolean).map((id) => userById.get(String(id))).find(Boolean) || null;
        return {
          visitorId: g._id,
          user: user ? { id: String(user._id), name: user.name, email: user.email, phone: user.phone } : null,
          firstSeen: g.firstSeen,
          lastSeen: g.lastSeen,
          lastPath: g.lastPath,
          views: g.views,
          sessions: g.sessions.length,
          productsViewed: g.products.length,
          cartClicks: g.cartClicks,
          device: g.device,
          browser: g.browser,
          source: g.utm.find(Boolean) || g.referrers.find(Boolean) || "Direct / none",
        };
      }),
    });
  } catch {
    return res.status(500).json({ message: "Unable to retrieve visitors" });
  }
};

// One visitor's journey: every page and click, plus their orders when signed in.
const getVisitorJourney = async (req, res) => {
  const visitorId = String(req.params.visitorId || "");
  if (!ID_PATTERN.test(visitorId)) return res.status(400).json({ message: "Invalid visitor" });
  try {
    const events = await PageView.find({ visitorId }).sort({ createdAt: -1 }).limit(300)
      .select("type path product createdAt sessionId device browser referrer utmSource utmCampaign user").lean();
    if (!events.length) return res.status(404).json({ message: "Visitor not found" });
    const userId = events.find((e) => e.user)?.user;
    const [user, orders, products] = await Promise.all([
      userId ? User.findById(userId).select("name email phone createdAt").lean() : null,
      userId ? Order.find({ user: userId }).select("totalAmount status paymentMethod paymentInfo.status createdAt items.name items.qty").sort({ createdAt: -1 }).limit(10).lean() : [],
      Product.find({ slug: { $in: [...new Set(events.map((e) => e.product).filter(Boolean))] } }).select("name slug").lean(),
    ]);
    const nameBySlug = new Map(products.map((p) => [p.slug, p.name]));
    return res.json({
      visitorId,
      user: user ? { id: String(user._id), name: user.name, email: user.email, phone: user.phone, joined: user.createdAt } : null,
      orders,
      events: events.map((e) => ({
        type: e.type || "pageview",
        path: e.path,
        product: e.product ? { slug: e.product, name: nameBySlug.get(e.product) || e.product } : null,
        at: e.createdAt,
        sessionId: e.sessionId,
        device: e.device,
        browser: e.browser,
        source: e.utmSource || e.referrer || "",
        campaign: e.utmCampaign || "",
      })),
    });
  } catch {
    return res.status(500).json({ message: "Unable to retrieve visitor" });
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
      { $match: qualifyingOrders(since) },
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

module.exports = { productFromPath, trackPageView, getAnalytics, getVisitors, getVisitorJourney, cleanTag, deviceFrom, browserFrom, referrerHost, cleanPath };
