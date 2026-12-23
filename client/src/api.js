import { defaultVariant, withVariant } from './utils/productVariants';

// Keep frontend and API on the same hostname in local development. Cookies are
// host-scoped, so hard-coding `localhost` breaks sessions when the app is opened
// through `127.0.0.1` (or another local hostname).
const defaultApiOrigin = typeof window === "undefined"
  ? "http://localhost:5000"
  : `${window.location.protocol}//${window.location.hostname}:5000`;
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || (import.meta.env.DEV ? '/api' : `${defaultApiOrigin}/api`)).replace(/\/$/, "");

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    credentials: "include",
    ...options,
    headers: { ...(options.body ? { "Content-Type": "application/json" } : {}), ...options.headers },
  });
  const payload = response.status === 204 ? null : await response.json().catch(() => null);
  if (!response.ok) throw new Error(payload?.message || `Request failed (${response.status})`);
  return payload;
}

export function toDisplayProduct(product) {
  const overallPrice = Number(product.price || 0);
  const mrp = Number(product.mrp || overallPrice);
  const discountPrice = Number(product.discountPrice || 0);
  const hasDiscount = discountPrice > 0 && discountPrice < overallPrice;
  const imageList = product.gallery?.length ? product.gallery : product.images || [];
  const image = imageList.find((item) => item?.url)?.url || "";
  const price = hasDiscount ? discountPrice : overallPrice;
  const originalPrice = mrp > price ? mrp : null;
  const displayProduct = {
    ...product,
    id: product._id,
    img: image,
    mrp,
    listPrice: overallPrice,
    baseStock: product.stock,
    baseMrp: mrp,
    price,
    originalPrice,
    save: originalPrice ? Math.round(((originalPrice - price) / originalPrice) * 100) : null,
    rating: product.ratingSummary?.average ?? product.avgRating ?? 0,
    reviews: product.ratingSummary?.count ?? product.numReviews ?? 0,
    category: typeof product.category === "object" ? product.category?.name || "" : "",
    weight: product.variants?.[0]?.name || product.variants?.[0]?.attributes?.find((attribute) => /weight/i.test(attribute.name))?.value || "",
  };
  return withVariant(displayProduct, defaultVariant(displayProduct));
}

function storedId(storage, key) {
  try {
    let id = storage.getItem(key);
    if (!id) {
      id = crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
      storage.setItem(key, id);
    }
    return id;
  } catch {
    return null; // Storage blocked (private mode etc.): skip tracking.
  }
}

// Anonymous page-view tracking for the admin traffic dashboard. Never blocks
// or breaks the page: failures are ignored.
function sendAnalytics(body) {
  try {
    const visitorId = storedId(window.localStorage, 'em_vid');
    const sessionId = storedId(window.sessionStorage, 'em_sid');
    if (!visitorId || !sessionId) return;
    fetch(`${API_BASE_URL}/analytics/pageview`, {
      method: 'POST',
      keepalive: true,
      credentials: 'include', // lets the server recognise a signed-in customer
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...body, visitorId, sessionId }),
    }).catch(() => {});
  } catch { /* analytics must never break the store */ }
}

export function trackPageView(path) {
  const params = new URLSearchParams(window.location.search);
  const utm = { source: params.get('utm_source') || '', medium: params.get('utm_medium') || '', campaign: params.get('utm_campaign') || '' };
  sendAnalytics({ path, referrer: document.referrer, ...(utm.source ? { utm } : {}) });
}

// type: 'add_to_cart' or 'buy_now'
export function trackProductClick(type, productSlug) {
  if (!productSlug) return;
  sendAnalytics({ type, product: productSlug, path: window.location.pathname });
}

export function getCollections() {
  return request("/collections");
}

export function checkDelivery(pincode) {
  return request(`/delivery/check?pincode=${encodeURIComponent(pincode)}`);
}

export function getInstagramReels({ limit = 6, after } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (after) params.set('after', after);
  return request(`/instagram/reels?${params}`);
}

export function getCollection(slug) {
  return request(`/collections/${encodeURIComponent(slug)}`);
}

export function getContent(type, slug) {
  if (!['blog', 'recipe'].includes(type)) throw new Error('Unknown content type');
  return request(`/${type === 'recipe' ? 'recipes' : 'blogs'}/${encodeURIComponent(slug)}`);
}

export async function getContentList(type) {
  if (!['blog', 'recipe'].includes(type)) throw new Error('Unknown content type');
  const result = await request(`/${type === 'recipe' ? 'recipes' : 'blogs'}`);
  return result.posts || [];
}

export function getBanners(placement = 'hero') {
  return request(`/banners${placement ? `?placement=${encodeURIComponent(placement)}` : ''}`);
}

export async function getProducts({ page = 1, limit = 100, search, category, minPrice, maxPrice, sort } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  for (const [key, value] of Object.entries({ search, category, minPrice, maxPrice, sort })) {
    if (value !== undefined && value !== null && value !== "") params.set(key, String(value));
  }
  const result = await request(`/products?${params}`);
  return { ...result, products: (result.products || []).map(toDisplayProduct) };
}

export async function getProduct(slug) {
  const product = await request(`/products/${encodeURIComponent(slug)}`);
  return toDisplayProduct(product);
}

export async function getProductReviews(productId, { page = 1, limit = 10, rating } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (rating) params.set("rating", String(rating));
  return request(`/products/${encodeURIComponent(productId)}/reviews?${params}`);
}

export async function getCategories() {
  return request("/categories");
}

export async function phoneTestLogin(phone, otp) {
  return request("/auth/phone-test-login", { method: "POST", body: JSON.stringify({ phone, otp }) });
}

export async function requestPhoneOtp(phone) {
  return request("/auth/phone-otp/request", { method: "POST", body: JSON.stringify({ phone }) });
}

export async function verifyPhoneOtp(phone, otp) {
  return request("/auth/phone-otp/verify", { method: "POST", body: JSON.stringify({ phone, otp }) });
}

export async function requestEmailOtp(email) {
  return request("/auth/email-otp/request", { method: "POST", body: JSON.stringify({ email }) });
}

export async function verifyEmailOtp(email, otp) {
  return request("/auth/email-otp/verify", { method: "POST", body: JSON.stringify({ email, otp }) });
}

export async function passwordLogin(email, password) {
  return request("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
}

export async function getCurrentUser() {
  return request("/users/me");
}

export async function logoutUser() {
  return request("/auth/logout", { method: "POST" });
}

export function createGuestRazorpayOrder(checkout) {
  return request("/orders/guest/create-razorpay-order", {
    method: "POST",
    body: JSON.stringify(checkout),
  });
}

export function createCodOrder(checkout) {
  return request("/orders/guest/cod-order", {
    method: "POST",
    body: JSON.stringify(checkout),
  });
}

export function verifyGuestPayment(payment) {
  return request("/orders/guest/verify-payment", {
    method: "POST",
    body: JSON.stringify(payment),
  });
}

export function applyCheckoutCoupon(code, orderAmount) {
  return request("/coupons/apply", {
    method: "POST",
    body: JSON.stringify({ code, orderAmount }),
  });
}

export function getMyOrders() {
  return request("/orders/my-orders");
}

