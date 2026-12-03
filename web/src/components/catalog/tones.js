// One colour family per fruit (DESIGN.md, section 2), so a fruit is always shown on the same
// colour: `field` behind the landing hero and the featured tiles, `soft` behind the photo on
// shop cards, the product page and the cart. Ink text stays readable on both (7:1 or more).
// The family comes from the fruit's name, so fruits the admin adds later get one too.
// deep: a darker shade of `field` for the large decorative words on the landing page (never for
// text that must be read). vivid: how bright the family looks; the hero opens on the brightest.
const TONES = {
  mango: { field: '#F8C94A', soft: '#FCEBB8', deep: '#EAAD27', vivid: 6 },
  orange: { field: '#F9A66C', soft: '#FDE1CC', deep: '#F0843F', vivid: 5 },
  red: { field: '#F4A3A0', soft: '#FADCDA', deep: '#E97F7B', vivid: 4 },
  yellow: { field: '#F2DE6B', soft: '#FAF1C2', deep: '#E0C23A', vivid: 3 },
  green: { field: '#BFD98A', soft: '#E5EFD2', deep: '#A1C163', vivid: 2 },
  brown: { field: '#D9B48F', soft: '#EFE2D3', deep: '#C6966A', vivid: 1 },
};

// First match wins: watermelon is red before melon is orange, grapefruit is orange before
// grape is green.
const RULES = [
  [/mango/, 'mango'],
  [/water ?melon|strawberr|cherr|pomegranate|plum|kala|red apple|raspberr|litchi|lychee/, 'red'],
  [/kinnow|malta|orange|grapefruit|apricot|papaya|peach|persimmon|melon|cantaloupe/, 'orange'],
  [/banana|lemon|golden|pineapple|quince/, 'yellow'],
  [/guava|pear|kiwi|grape|lime|apple|fig/, 'green'],
  [/date|khajoor|walnut|almond/, 'brown'],
];

export function toneFor(product) {
  const name = `${product?.product_name ?? ''} ${product?.image_url ?? ''}`.toLowerCase();
  const rule = RULES.find(([pattern]) => pattern.test(name));
  return TONES[rule ? rule[1] : 'green'];
}

// Index of the brightest fruit in a list (the first one if several are as bright).
export function brightest(products) {
  let best = 0;
  products.forEach((p, i) => {
    if (toneFor(p).vivid > toneFor(products[best]).vivid) best = i;
  });
  return best;
}
