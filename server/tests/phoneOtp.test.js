const test = require("node:test");
const assert = require("node:assert/strict");
process.env.JWT_SECRET = process.env.JWT_SECRET || "test-secret";
const { createPhoneOtpController } = require("../controllers/phoneOtpController");
const { otpTemplatePayload, sendOtp, whatsappConfig } = require("../services/whatsapp");
const { normalizeIndianMobile, isPhonePlaceholderEmail, phonePlaceholderEmail } = require("../utils/phoneIdentity");

const createResponse = () => ({
  statusCode: 200, payload: null,
  status(code) { this.statusCode = code; return this; },
  json(body) { this.payload = body; return this; },
});

// In-memory stand-ins for the two Mongoose models used by the controller.
function fakeStore() {
  const otps = new Map(); const users = [];
  const wrap = (doc) => doc && Object.assign(doc, { async save() { otps.set(doc.phone, doc); } });
  const query = (value) => ({ select: () => Promise.resolve(value), then: (r, j) => Promise.resolve(value).then(r, j) });
  const PhoneOtp = {
    findOne: ({ phone }) => query(wrap(otps.get(phone))),
    create: async (doc) => { if (otps.has(doc.phone)) throw Object.assign(new Error("dup"), { code: 11000 }); otps.set(doc.phone, { ...doc }); return wrap(otps.get(doc.phone)); },
    updateOne: async ({ phone }, update) => { const d = otps.get(phone); if (d) { Object.assign(d, update.$set); d.sendCount += update.$inc?.sendCount || 0; } },
    deleteOne: async ({ phone }) => { otps.delete(phone); },
  };
  const User = {
    findOne: (filter) => query(users.find((u) => Object.entries(filter).every(([k, v]) => u[k] === v)) || null),
    create: async (doc) => { const u = { _id: `u${users.length + 1}`, ...doc }; users.push(u); return u; },
  };
  return { otps, users, PhoneOtp, User };
}

function setup(overrides = {}) {
  const store = fakeStore(); const sent = []; let clock = Date.parse("2026-12-21T10:00:00Z"); const tokens = [];
  const controller = createPhoneOtpController({
    User: store.User, PhoneOtp: store.PhoneOtp,
    sendOtp: async (phone, code) => { sent.push({ phone, code }); },
    isConfigured: () => true, issueToken: (res, id) => tokens.push(id), now: () => clock,
    ...overrides,
  });
  return { ...store, controller, sent, tokens, advance: (ms) => { clock += ms; } };
}

const req = (body, ip = "1.1.1.1") => ({ body, ip });

test("normalizes Indian mobile numbers to WhatsApp format", () => {
  assert.equal(normalizeIndianMobile("76919 09306"), "917691909306");
  assert.equal(normalizeIndianMobile("+91 7691909306"), "917691909306");
  assert.equal(normalizeIndianMobile("07691909306"), "917691909306");
  assert.equal(normalizeIndianMobile("1234567890"), "");
  assert.equal(normalizeIndianMobile("98765"), "");
});

test("sends a six-digit code and signs in a new customer with it", async () => {
  const t = setup();
  const r1 = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), r1);
  assert.equal(r1.statusCode, 200);
  assert.equal(t.sent.length, 1);
  assert.equal(t.sent[0].phone, "919876543210");
  assert.match(t.sent[0].code, /^\d{6}$/);
  assert.notEqual(t.otps.get("919876543210").codeHash, t.sent[0].code);

  const r2 = createResponse();
  await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: t.sent[0].code }), r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(r2.payload.phone, "+919876543210");
  assert.ok(isPhonePlaceholderEmail(r2.payload.email));
  assert.equal(t.tokens.length, 1);
  assert.equal(t.otps.has("919876543210"), false);
});

test("returning customer signs in to the same account", async () => {
  const t = setup();
  t.users.push({ _id: "existing", name: "Asha", email: "asha@example.com", phone: "+919876543210", role: "user" });
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), createResponse());
  const res = createResponse();
  await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: t.sent[0].code }), res);
  assert.equal(res.payload._id, "existing");
  assert.equal(t.users.length, 1);
});

test("wrong codes are rejected and lock out after five attempts", async () => {
  const t = setup();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), createResponse());
  const wrong = t.sent[0].code === "000000" ? "111111" : "000000";
  for (let i = 0; i < 5; i += 1) {
    const res = createResponse();
    await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: wrong }), res);
    assert.equal(res.statusCode, 401);
  }
  const res = createResponse();
  await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: t.sent[0].code }), res);
  assert.equal(res.statusCode, 401);
  assert.equal(t.tokens.length, 0);
});

test("expired codes are rejected", async () => {
  const t = setup();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), createResponse());
  t.advance(11 * 60 * 1000);
  const res = createResponse();
  await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: t.sent[0].code }), res);
  assert.equal(res.statusCode, 401);
});

test("enforces a one-minute resend wait and five sends per hour", async () => {
  const t = setup();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), createResponse());
  const tooSoon = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), tooSoon);
  assert.equal(tooSoon.statusCode, 429);
  for (let i = 0; i < 4; i += 1) {
    t.advance(61 * 1000);
    const res = createResponse();
    await t.controller.requestPhoneOtp(req({ phone: "9876543210" }, `2.2.2.${i}`), res);
    assert.equal(res.statusCode, 200);
  }
  t.advance(61 * 1000);
  const capped = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }, "3.3.3.3"), capped);
  assert.equal(capped.statusCode, 429);
  assert.equal(t.sent.length, 5);
});

test("never sends a code to an admin's number", async () => {
  const t = setup();
  t.users.push({ _id: "admin", email: "admin@example.com", phone: "+919876543210", role: "admin" });
  const res = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(t.sent.length, 0);
});

test("a failed WhatsApp send lets the customer retry immediately", async () => {
  let fail = true; const sent = [];
  const t = setup({ sendOtp: async (phone, code) => { if (fail) throw new Error("boom"); sent.push(code); } });
  const r1 = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), r1);
  assert.equal(r1.statusCode, 502);
  fail = false;
  const r2 = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), r2);
  assert.equal(r2.statusCode, 200);
  assert.equal(sent.length, 1);
});

test("returns 503 when WhatsApp is not configured", async () => {
  const t = setup({ isConfigured: () => false });
  const res = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "9876543210" }), res);
  assert.equal(res.statusCode, 503);
});

test("rejects invalid numbers and malformed codes", async () => {
  const t = setup();
  const r1 = createResponse();
  await t.controller.requestPhoneOtp(req({ phone: "12345" }), r1);
  assert.equal(r1.statusCode, 400);
  const r2 = createResponse();
  await t.controller.verifyPhoneOtp(req({ phone: "9876543210", otp: "12ab" }), r2);
  assert.equal(r2.statusCode, 400);
});

test("WhatsApp payload puts the code in the body and the copy-code button", () => {
  const payload = otpTemplatePayload("919876543210", "123456", { template: "login_otp", language: "en" });
  assert.equal(payload.to, "919876543210");
  assert.equal(payload.template.name, "login_otp");
  assert.equal(payload.template.components[0].parameters[0].text, "123456");
  assert.equal(payload.template.components[1].sub_type, "url");
  assert.equal(payload.template.components[1].parameters[0].text, "123456");
});

test("sendOtp posts to the configured phone number id with the bearer token", async () => {
  const config = whatsappConfig({ WHATSAPP_PHONE_NUMBER_ID: "123", WHATSAPP_ACCESS_TOKEN: "tok", META_GRAPH_VERSION: "v22.0" });
  let call;
  await sendOtp("919876543210", "654321", { config, fetchImpl: async (url, init) => { call = { url, init }; return { ok: true }; } });
  assert.equal(call.url, "https://graph.facebook.com/v22.0/123/messages");
  assert.equal(call.init.headers.Authorization, "Bearer tok");
  await assert.rejects(
    sendOtp("919876543210", "654321", { config, fetchImpl: async () => ({ ok: false, status: 400, json: async () => ({ error: { code: 132001, message: "Template does not exist" } }) }) }),
    /132001/,
  );
  assert.equal(whatsappConfig({}), null);
});

test("placeholder emails are stable per phone and recognisable", () => {
  const a = phonePlaceholderEmail("919876543210", "s");
  assert.equal(a, phonePlaceholderEmail("919876543210", "s"));
  assert.notEqual(a, phonePlaceholderEmail("919876543211", "s"));
  assert.ok(isPhonePlaceholderEmail(a));
  assert.equal(isPhonePlaceholderEmail("someone@gmail.com"), false);
});
