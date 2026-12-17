/**
 * Smaller, modern-format copy of a Cloudinary image, made on the fly by Cloudinary.
 * The original upload stays untouched on Cloudinary; only the URL we show changes.
 *
 *   f_auto  -> WebP / AVIF for browsers that support them
 *   q_auto  -> quality picked so the difference is not visible
 *   c_limit -> shrink to `width` if larger; never upscale, never crop
 *   dpr_auto is not used: we ask for 2x the CSS width ourselves, so phones stay sharp.
 *
 * Any non-Cloudinary URL (local assets, Instagram, Unsplash, empty) is returned as is.
 *
 * Usage: <img src={cloudinaryImage(url, 600)} />   // width in CSS px * 2 for sharp screens
 */
const UPLOAD_SEGMENT = '/image/upload/';

export function cloudinaryImage(url, width) {
  if (typeof url !== 'string' || !url.includes('res.cloudinary.com') || !url.includes(UPLOAD_SEGMENT)) return url;
  const [before, after] = url.split(UPLOAD_SEGMENT);
  // Already has a transformation (e.g. "f_auto,..."), leave it alone.
  if (/^[a-z]{1,3}_[^/]*\//.test(after) && !/^v\d+\//.test(after)) return url;
  const parts = ['f_auto', 'q_auto'];
  if (width) parts.push('c_limit', `w_${Math.round(width)}`);
  return `${before}${UPLOAD_SEGMENT}${parts.join(',')}/${after}`;
}

// Common sizes (about 2x the size each image is shown at).
export const IMAGE_SIZES = {
  thumb: 160,   // cart, checkout, account, gallery thumbnails (shown at 56-64px)
  card: 600,    // product cards (shown at ~250-300px)
  cover: 900,   // blog / recipe / collection cards
  detail: 1200, // product page main image, zoom stays sharp
  wide: 1920,   // full-width banners and headers
  mobileBanner: 1080,
};
