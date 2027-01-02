// Filtering for the all-products shop page. Options are derived from the loaded
// products, so a new category or brand shows up without a code change.

const PRICE_BANDS = [
  { label: 'Under ₹5,000', min: 0, max: 5000 },
  { label: '₹5,000 – ₹10,000', min: 5000, max: 10000 },
  { label: '₹10,000 – ₹15,000', min: 10000, max: 15000 },
  { label: 'Above ₹15,000', min: 15000, max: Infinity },
];

// Colour names are descriptive ("Shiny black & pale gold"), so group by keyword.
const COLOR_FAMILIES = {
  Black: ['black'],
  Brown: ['brown'],
  Havana: ['havana', 'tortoise'],
  Grey: ['grey', 'gray'],
  Gold: ['gold', 'arista'],
  Silver: ['silver'],
  Blue: ['blue'],
  Green: ['green'],
  Red: ['red', 'bordeaux', 'burgundy'],
  Pink: ['pink', 'fuchsia', 'fuxia'],
  Violet: ['violet', 'purple', 'wisteria'],
  Transparent: ['transparent'],
};

const AUDIENCES = ['Men', 'Women', 'Kids', 'Unisex'];
const SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL'];
const GENDERS = { man: 'Men', men: 'Men', woman: 'Women', women: 'Women', kid: 'Kids', kids: 'Kids', unisex: 'Unisex' };

export const normalizeGender = (gender) => GENDERS[String(gender ?? '').trim().toLowerCase()] ?? '';

const attribute = (product, name) =>
  product.frameAttributes?.find((a) => a.name.toLowerCase() === name.toLowerCase())?.value?.trim() ?? '';

const sizesOf = (product) =>
  attribute(product, 'Exact Size').split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

const colorsOf = (product) => {
  const color = attribute(product, 'Frame Color').toLowerCase();
  return Object.keys(COLOR_FAMILIES).filter((family) =>
    COLOR_FAMILIES[family].some((word) => new RegExp(`\\b${word}`).test(color)));
};

const priceBandOf = (product) =>
  PRICE_BANDS.find((band) => product.price >= band.min && product.price < band.max)?.label;

// Each section: the values a product has for it.
const SECTIONS = [
  { id: 'Category', values: (p) => [p.category] },
  { id: 'Price', values: (p) => [priceBandOf(p)], order: PRICE_BANDS.map((b) => b.label) },
  {
    id: 'Audience',
    order: AUDIENCES,
    values: (p) => [normalizeGender(p.gender)],
    // Unisex frames also belong under Men and Women.
    matches: (p, selected) => {
      const gender = normalizeGender(p.gender);
      return selected.includes(gender)
        || (gender === 'Unisex' && (selected.includes('Men') || selected.includes('Women')));
    },
  },
  { id: 'Brands', values: (p) => [p.brand] },
  { id: 'Shapes', values: (p) => [attribute(p, 'Shape')] },
  { id: 'Frame Material', values: (p) => [attribute(p, 'Frame Material')] },
  { id: 'Colors', values: colorsOf, order: Object.keys(COLOR_FAMILIES) },
  { id: 'Sizes', values: sizesOf, order: SIZE_ORDER },
];

export function buildFilterSections(products) {
  return SECTIONS.map(({ id, values, order }) => {
    const present = new Set(products.flatMap(values).filter(Boolean));
    const options = order
      ? order.filter((option) => present.has(option))
      : [...present].sort((a, b) => a.localeCompare(b));
    // The shared Filters component expects colour options as objects.
    return { id, options: id === 'Colors' ? options.map((colorName) => ({ colorName })) : options };
  }).filter((section) => section.options.length > 0);
}

export function filterCatalog(products, selected) {
  const active = SECTIONS.filter(({ id }) => selected[id]?.length);
  return products.filter((product) => active.every(({ id, values, matches }) =>
    matches
      ? matches(product, selected[id])
      : values(product).some((value) => selected[id].includes(value))));
}
