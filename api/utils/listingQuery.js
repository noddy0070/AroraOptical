// Turns the listing pages' filter and sort choices into MongoDB queries, so that only the
// requested page ever leaves the database. Section names are the ones the filter panel shows.

export const PRICE_BANDS = [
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

// The stored gender values each audience choice covers. Unisex frames also belong under Men and Women.
const AUDIENCES = {
  Men: ['man', 'men', 'unisex'],
  Women: ['woman', 'women', 'unisex'],
  Kids: ['kid', 'kids'],
  Unisex: ['unisex'],
};

// What a product card shows; descriptions, attributes and extra images stay in the database.
export const CARD_FIELDS = { modelName: 1, modelTitle: 1, brand: 1, price: 1, orders: 1, images: { $slice: 1 } };

const SECTION_NAMES = ['Category', 'Price', 'Audience', 'Brands', 'Shapes', 'Frame Type', 'Frame Material', 'Colors', 'Sizes'];
const MAX_VALUES = 50;
const MAX_VALUE_LENGTH = 100;

export const escapeRegex = (text) => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// The value, ignoring case and extra spaces.
const loosePattern = (value) => value.trim().split(/\s+/).map(escapeRegex).join('\\s+');
const exactly = (value) => new RegExp(`^\\s*${loosePattern(value)}\\s*$`, 'i');

export const parseListingFilters = (raw) => {
  if (typeof raw !== 'string') return {};
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return {};
  }
  const filters = {};
  for (const name of SECTION_NAMES) {
    const values = Array.isArray(data?.[name])
      ? data[name].filter((v) => typeof v === 'string' && v.trim() && v.length <= MAX_VALUE_LENGTH).slice(0, MAX_VALUES)
      : [];
    if (values.length) filters[name] = values;
  }
  return filters;
};

const NOTHING = { _id: { $in: [] } };

const textIn = (field, patterns) => (patterns.length ? { [field]: { $in: patterns } } : NOTHING);

const attributeIn = (name, patterns) => (patterns.length
  ? { frameAttributes: { $elemMatch: { name: exactly(name), value: { $in: patterns } } } }
  : NOTHING);

const BUILDERS = {
  Category: (values) => textIn('category', values.map(exactly)),
  Price: (values) => {
    const ranges = PRICE_BANDS.filter((band) => values.includes(band.label))
      .map(({ min, max }) => ({ price: max === Infinity ? { $gte: min } : { $gte: min, $lt: max } }));
    return ranges.length ? { $or: ranges } : NOTHING;
  },
  Audience: (values) => textIn('gender', [...new Set(values.flatMap((v) => AUDIENCES[v] ?? []))].map(exactly)),
  Brands: (values) => textIn('brand', values.map(exactly)),
  Shapes: (values) => attributeIn('Shape', values.map(exactly)),
  'Frame Type': (values) => attributeIn('Frame Type', values.map(exactly)),
  'Frame Material': (values) => attributeIn('Frame Material', values.map(exactly)),
  Colors: (values) => attributeIn('Frame Color',
    values.flatMap((family) => COLOR_FAMILIES[family] ?? []).map((word) => new RegExp(`\\b${word}`, 'i'))),
  // one value holds every size the frame comes in: "M, L, XL"
  Sizes: (values) => attributeIn('Exact Size',
    values.map((size) => new RegExp(`(^|,)\\s*${loosePattern(size)}\\s*(,|$)`, 'i'))),
};

// Sections are ANDed together; the values within one section are alternatives.
export const buildListingFilter = (filters) => {
  const conditions = Object.entries(filters).map(([name, values]) => BUILDERS[name](values));
  return conditions.length ? { $and: conditions } : {};
};

const SORTS = {
  price_asc: ['price', 1],
  price_desc: ['price', -1],
  newest: ['_id', -1],
  best: ['orders', -1],
};

// `sort` lists the choices in the order they were picked: the latest is the primary key and
// earlier ones break ties. A unique last key keeps products from repeating across pages.
export const buildListingSort = (sort, fallback = {}) => {
  const chosen = typeof sort === 'string' ? sort.split(',').reverse() : [];
  const order = new Map();
  for (const [field, direction] of [...chosen.map((id) => SORTS[id]).filter(Boolean), ...Object.entries(fallback)]) {
    if (!order.has(field)) order.set(field, direction);
  }
  if (!order.has('_id')) order.set('_id', 1);
  return Object.fromEntries(order);
};
