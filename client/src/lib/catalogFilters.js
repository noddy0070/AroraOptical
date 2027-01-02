// Filter panel sections for the listing pages, built from the server's filter options so a
// new category or brand shows up without a code change. Matching itself happens on the server
// (api/utils/listingQuery.js).

const PRICE_ORDER = ['Under ₹5,000', '₹5,000 – ₹10,000', '₹10,000 – ₹15,000', 'Above ₹15,000'];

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

// Values are compared ignoring case.
const key = (value) => String(value).toLowerCase();

const toSizes = (text) => text.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean);

const toColorFamilies = (text) => Object.keys(COLOR_FAMILIES).filter((family) =>
  COLOR_FAMILIES[family].some((word) => new RegExp(`\\b${word}`).test(text.toLowerCase())));

// Each section: which fetched option list it comes from. `catalog` sections are only wanted
// on the page that lists every category.
const SECTIONS = [
  { id: 'Category', source: 'category', catalog: true },
  { id: 'Price', source: 'price', order: PRICE_ORDER, catalog: true },
  { id: 'Audience', source: 'gender', order: AUDIENCES, fromSource: (value) => [normalizeGender(value)] },
  { id: 'Brands', source: 'brand' },
  { id: 'Shapes', source: 'shape' },
  { id: 'Frame Type', source: 'frameType' },
  { id: 'Frame Material', source: 'material' },
  { id: 'Colors', source: 'color', order: Object.keys(COLOR_FAMILIES), fromSource: toColorFamilies },
  { id: 'Sizes', source: 'size', order: SIZE_ORDER, fromSource: toSizes },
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

// Sections from the fetched options: { brand: [...], shape: [...], ... }
export function buildOptionSections(options, selected = {}, { catalogSections = false } = {}) {
  if (!options) return [];
  return SECTIONS.filter((section) => catalogSections || !section.catalog)
    .map((section) => toSection(
      section,
      (options[section.source] ?? []).flatMap(section.fromSource ?? ((value) => [value])),
      selected[section.id],
    ))
    .filter((section) => section.options.length > 0);
}
