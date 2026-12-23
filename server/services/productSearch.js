// Turns what a shopper types into a MongoDB filter: every word must match, in
// any order, with plurals and common Hindi/English names treated as equal.
const SYNONYMS = [
  ["oil", "tel", "तेल"],
  ["ghee", "ghi", "घी"],
  ["honey", "shahad", "shehad", "madhu", "शहद"],
  ["jaggery", "gud", "gur", "गुड़"],
  ["atta", "aata", "flour", "आटा"],
  ["suji", "sooji", "soji", "semolina", "सूजी"],
  ["sesame", "til", "तिल"],
  ["almond", "badam", "बादाम"],
  ["cashew", "kaju", "काजू"],
  ["walnut", "akhrot", "अखरोट"],
  ["pistachio", "pista", "पिस्ता"],
  ["flax", "alsi", "अलसी"],
  ["groundnut", "peanut", "mungfali", "moongfali", "मूंगफली"],
  ["mustard", "sarson", "सरसों"],
  ["coconut", "nariyal", "नारियल"],
  ["sunflower", "surajmukhi", "सूरजमुखी"],
  ["corn", "maize", "makka", "makki", "मक्का"],
  ["watermelon", "tarbooj", "तरबूज"],
  ["ragi", "nachni", "रागी"],
  ["jowar", "sorghum", "ज्वार"],
  ["bajra", "बाजरा"],
  ["isabgol", "psyllium"],
].map((group) => group.map((word) => word.normalize("NFKC")));

// True of the whole store, or filler, so they must not rule products out.
const IGNORED = new Set(["organic", "pure", "natural", "and", "the", "for", "of", "with"]);
const QUANTITY = /(^|\s)\d+(?:\.\d+)?\s*(?:g|gm|gms|gram|grams|kg|ml|l|ltr|litre|liter|litres|liters)(?=\s|$)/g;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const singular = (word) => (word.length > 3 && /[^s]s$/.test(word) ? word.slice(0, -1) : word);

function wordPattern(word) {
  const base = singular(word);
  // From 3 letters a partly typed synonym counts too, for live suggestions.
  const related = SYNONYMS
    .filter((group) => group.some((term) => term === base || (base.length >= 3 && term.startsWith(base))))
    .flat()
    .filter((term) => term !== base);
  // The typed word may sit inside another ("nut" in "Walnuts"); synonyms must
  // start a word so that "til" does not find "lentil".
  return [escapeRegex(base), ...[...new Set(related)].map((term) => `(?:^|[\\s(/-])${escapeRegex(term)}`)].join("|");
}

// Returns null when the search does not narrow anything (blank or "organic").
function buildNameSearch(input) {
  const text = String(input ?? "").slice(0, 100).normalize("NFKC").toLowerCase().trim();
  if (!text) return null;
  const allWords = text.replace(QUANTITY, " ").match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  const words = [...new Set(allWords)].filter((word) => !IGNORED.has(word));
  if (!words.length) return allWords.length ? null : { name: { $regex: escapeRegex(text), $options: "i" } };
  return { $and: words.map((word) => ({ name: { $regex: wordPattern(word), $options: "i" } })) };
}

module.exports = { buildNameSearch };
