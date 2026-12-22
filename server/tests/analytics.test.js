const test = require("node:test");
const assert = require("node:assert/strict");
const { trackPageView, deviceFrom, browserFrom, referrerHost, cleanPath } = require("../controllers/analyticsController");

const createResponse = () => ({
  statusCode: 200,
  payload: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.payload = body; return this; },
  end() { return this; },
});
const request = (body, ua) => ({ body, ip: "1.2.3.4", get: (h) => (h.toLowerCase() === "user-agent" ? ua : "") });

test("device and browser are read from the user agent", () => {
  const iphone = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";
  const windowsChrome = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/120.0 Safari/537.36";
  const edge = `${windowsChrome} Edg/120.0`;
  assert.equal(deviceFrom(iphone), "mobile");
  assert.equal(browserFrom(iphone), "Safari");
  assert.equal(deviceFrom(windowsChrome), "desktop");
  assert.equal(browserFrom(windowsChrome), "Chrome");
  assert.equal(browserFrom(edge), "Edge");
});

test("referrer keeps only external host names", () => {
  assert.equal(referrerHost("https://www.google.com/search?q=ghee", "theearthmitra.com"), "google.com");
  assert.equal(referrerHost("https://theearthmitra.com/products", "theearthmitra.com"), "");
  assert.equal(referrerHost("not a url", ""), "");
});

test("paths drop query strings and reject non-paths", () => {
  assert.equal(cleanPath("/products?sort=price#top"), "/products");
  assert.equal(cleanPath("https://evil.example"), null);
});

test("bots are ignored and bad ids are rejected without touching the database", async () => {
  const bot = createResponse();
  await trackPageView(request({ path: "/", visitorId: "abcdefgh12", sessionId: "abcdefgh12" }, "Googlebot/2.1"), bot);
  assert.equal(bot.statusCode, 204);

  const bad = createResponse();
  await trackPageView(request({ path: "/", visitorId: "x", sessionId: "abcdefgh12" }, "Mozilla/5.0 Chrome/120"), bad);
  assert.equal(bad.statusCode, 400);
});

test("product pages are linked to their product slug", () => {
  const { productFromPath } = require("../controllers/analyticsController");
  assert.equal(productFromPath("/products/a2-desi-ghee"), "a2-desi-ghee");
  assert.equal(productFromPath("/products/a2-desi-ghee/"), "a2-desi-ghee");
  assert.equal(productFromPath("/products"), "");
  assert.equal(productFromPath("/blogs/ghee"), "");
});

test("product click events need a valid product slug", async () => {
  const res = createResponse();
  await trackPageView(request({ type: "add_to_cart", path: "/", visitorId: "abcdefgh12", sessionId: "abcdefgh12" }, "Mozilla/5.0 Chrome/120"), res);
  assert.equal(res.statusCode, 400);

  const unknown = createResponse();
  await trackPageView(request({ type: "hack", path: "/", visitorId: "abcdefgh12", sessionId: "abcdefgh12" }, "Mozilla/5.0 Chrome/120"), unknown);
  assert.equal(unknown.statusCode, 400);
});

test("missing visitor ids are rejected, not stored", async () => {
  const res = createResponse();
  await trackPageView(request({ path: "/" }, "Mozilla/5.0 Chrome/120"), res);
  assert.equal(res.statusCode, 400);
});

test("campaign tags are cleaned to safe lowercase text", () => {
  const { cleanTag } = require("../controllers/analyticsController");
  assert.equal(cleanTag("Instagram"), "instagram");
  assert.equal(cleanTag("<script>diwali</script>"), "scriptdiwaliscript");
  assert.equal(cleanTag(undefined), "");
});

test("signed-in admin browsing is not recorded", async () => {
  const jwt = require("jsonwebtoken");
  const User = require("../models/User");
  const PageView = require("../models/PageView");
  const originalSecret = process.env.JWT_SECRET;
  const originalFind = User.findById, originalCreate = PageView.create;
  process.env.JWT_SECRET = "test-secret";
  let created = 0;
  User.findById = () => ({ select: () => ({ lean: async () => ({ role: "admin" }) }) });
  PageView.create = async () => { created += 1; };
  try {
    const res = createResponse();
    const req = request({ path: "/", visitorId: "abcdefgh12", sessionId: "abcdefgh12" }, "Mozilla/5.0 Chrome/120");
    req.cookies = { token: jwt.sign({ id: "507f1f77bcf86cd799439011" }, "test-secret") };
    await trackPageView(req, res);
    assert.equal(res.statusCode, 204);
    assert.equal(created, 0);
  } finally {
    User.findById = originalFind; PageView.create = originalCreate;
    if (originalSecret === undefined) delete process.env.JWT_SECRET; else process.env.JWT_SECRET = originalSecret;
  }
});
