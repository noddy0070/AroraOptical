// Filtering for the listing pages. Options come from the data (the loaded products, or the
// cached filter options), so a new category or brand shows up without a code change.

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

// Values are compared ignoring case and extra spaces.
const clean = (value) => String(value ?? '').trim().replace(/\s+/g, ' ');
const key = (value) => clean(value).toLowerCase();

const attribute = (product, name) =>
  clean(product.frameAttributes?.find((a) => key(a.name) === key(name))?.value);

const toSizes = (text) => text.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

const toColorFamilies = (text) => Object.keys(COLOR_FAMILIES).filter((family) =>
  COLOR_FAMILIES[family].some((word) => new RegExp(`\\b${word}`).test(text.toLowerCase())));

const priceBandOf = (product) =>
  PRICE_BANDS.find((band) => product.price >= band.min && product.price < band.max)?.label;

// Each section: the values a product has for it. Sections with a `source` can also be built
// from the fetched filter options, through `fromSource`.
const SECTIONS = [
  { id: 'Category', values: (p) => [p.category] },
  { id: 'Price', values: (p) => [priceBandOf(p)], order: PRICE_BANDS.map((b) => b.label) },
  {
    id: 'Audience',
    order: AUDIENCES,
    source: 'gender',
    fromSource: (value) => [normalizeGender(value)],
    values: (p) => [normalizeGender(p.gender)],
    // Unisex frames also belong under Men and Women.
    matches: (p, selected) => {
      const gender = normalizeGender(p.gender);
      return selected.includes(gender)
        || (gender === 'Unisex' && (selected.includes('Men') || selected.includes('Women')));
    },
  },
  { id: 'Brands', source: 'brand', values: (p) => [clean(p.brand)] },
  { id: 'Shapes', source: 'shape', values: (p) => [attribute(p, 'Shape')] },
  { id: 'Frame Type', source: 'frameType', values: (p) => [attribute(p, 'Frame Type')] },
  { id: 'Frame Material', source: 'material', values: (p) => [attribute(p, 'Frame Material')] },
  {
    id: 'Colors',
    order: Object.keys(COLOR_FAMILIES),
    source: 'color',
    fromSource: toColorFamilies,
    values: (p) => toColorFamilies(attribute(p, 'Frame Color')),
  },
  { id: 'Sizes', order: SIZE_ORDER, source: 'size', fromSource: toSizes, values: (p) => toSizes(attribute(p, 'Exact Size')) },
];

// Ticked options stay listed even if the data no longer includes them, so they can be unticked.
const toSection = ({ id, order }, found, selected = []) => {
  const present = new Map([...found, ...selected].filter(Boolean).map((value) => [key(value), value]));
  const options = order
    ? order.filter((option) => present.has(key(option)))
    : [...present.values()].sort((a, b) => a.localeCompare(b));
  // The shared Filters component expects colour options as objects.
  return { id, options: id === 'Colors' ? options.map((colorName) => ({ colorName })) : options };
};

const hasOptions = (section) => section.options.length > 0;

export function buildFilterSections(products, selected = {}) {
  return SECTIONS.map((section) => toSection(section, products.flatMap(section.values), selected[section.id]))
    .filter(hasOptions);
}

// The same sections from the fetched options: { brand: [...], shape: [...], ... }
export function buildOptionSections(options, selected = {}) {
  if (!options) return [];
  return SECTIONS.filter((section) => section.source)
    .map((section) => toSection(
      section,
      (options[section.source] ?? []).flatMap(section.fromSource ?? ((value) => [value])),
      selected[section.id],
    ))
    .filter(hasOptions);
}

export function filterCatalog(products, selected) {
  const active = SECTIONS.filter(({ id }) => selected[id]?.length);
  return products.filter((product) => active.every(({ id, values, matches }) => {
    if (matches) return matches(product, selected[id]);
    const wanted = new Set(selected[id].map(key));
    return values(product).some((value) => wanted.has(key(value)));
  }));
}
