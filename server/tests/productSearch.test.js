const test = require("node:test");
const assert = require("node:assert/strict");
const { buildNameSearch } = require("../services/productSearch");

const NAMES = [
  "Himalayan Dark Forest Honey", "Jaggery Powder (Unrefined Gud)", "A2 Cultured Cow Ghee (Danedar, Bilona Method)",
  "Wood-Pressed Sesame Oil (Til Tel) - 1 Ltr", "Wood-Pressed Almond Oil (Badam Rogan) - 1 Ltr", "Almonds (Badam) - 250 g",
  "Walnuts (Akhrot) - 250 g", "Ragi Atta (Finger Millet Flour) - 500 g", "Red Lentil - 500 g",
];
const find = (input) => {
  const filter = buildNameSearch(input);
  if (!filter) return NAMES;
  return NAMES.filter((name) => (filter.$and || [filter]).every((part) => new RegExp(part.name.$regex, part.name.$options).test(name)));
};

test("words match in any order, with extra spaces and without the hyphen", () => {
  assert.deepEqual(find("ghee cow"), [NAMES[2]]);
  assert.deepEqual(find("  almond   oil "), [NAMES[4]]);
  assert.deepEqual(find("wood pressed"), [NAMES[3], NAMES[4]]);
});

test("plurals, Hindi names and partly typed words match", () => {
  assert.deepEqual(find("oils"), [NAMES[3], NAMES[4]]);
  assert.deepEqual(find("shahad"), [NAMES[0]]);
  assert.deepEqual(find("शहद"), [NAMES[0]]);
  assert.deepEqual(find("गुड़"), [NAMES[1]]);
  assert.deepEqual(find("shah"), [NAMES[0]]);
  assert.deepEqual(find("nut"), [NAMES[6]]);
});

test("filler words and pack sizes do not hide products", () => {
  assert.deepEqual(find("organic honey 500g"), [NAMES[0]]);
  assert.equal(buildNameSearch("organic"), null);
  assert.equal(buildNameSearch("   "), null);
});

test("unrelated and special-character searches stay safe", () => {
  assert.deepEqual(find("sesame"), [NAMES[3]]);
  assert.deepEqual(find("laptop"), []);
  assert.deepEqual(find(".*"), []);
  assert.deepEqual(find("honey (.*"), [NAMES[0]]);
});
