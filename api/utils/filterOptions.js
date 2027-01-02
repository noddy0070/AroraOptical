// Turns the grouped values from the database into the filter option lists: trimmed, without
// blanks, and with case or spacing variants merged under their commonest spelling.

import { PRICE_BANDS } from './listingQuery.js';

const ATTRIBUTE_LISTS = {
  shape: 'shape',
  'frame type': 'frameType',
  'frame material': 'material',
  'frame color': 'color',
  'exact size': 'size',
};
const PLACEHOLDERS = new Set(['', 'null', 'undefined', 'n/a', 'na', '-']);

const clean = (value) => (typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '');
const display = (value) => (value === value.toLowerCase() ? value.charAt(0).toUpperCase() + value.slice(1) : value);

export const ATTRIBUTE_NAME_PATTERN = new RegExp(`^\\s*(${Object.keys(ATTRIBUTE_LISTS).join('|')})\\s*$`, 'i');

export function buildFilterOptions({ category = [], price = [], brand = [], gender = [], attributes = [] } = {}) {
  // list name -> lowercased value -> spelling -> number of products
  const lists = Object.fromEntries(
    ['category', 'gender', 'brand', ...Object.values(ATTRIBUTE_LISTS)].map((name) => [name, new Map()])
  );
  const add = (list, raw, count) => {
    const value = clean(raw);
    const key = value.toLowerCase();
    if (PLACEHOLDERS.has(key)) return;
    const spellings = lists[list].get(key) ?? new Map();
    spellings.set(value, (spellings.get(value) ?? 0) + count);
    lists[list].set(key, spellings);
  };

  for (const { _id, n } of category) add('category', _id, n);
  for (const { _id, n } of brand) add('brand', _id, n);
  for (const { _id, n } of gender) add('gender', _id, n);
  for (const { _id, n } of attributes) {
    const list = ATTRIBUTE_LISTS[clean(_id?.name).toLowerCase()];
    if (!list) continue;
    if (list !== 'size') add(list, _id.value, n);
    // one value holds every size the frame comes in: "M, L, XL"
    else for (const size of String(_id.value ?? '').split(',')) add(list, size.toUpperCase(), n);
  }

  const commonest = (spellings) => [...spellings].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0][0];
  const options = Object.fromEntries(
    Object.entries(lists).map(([name, values]) => [
      name,
      [...values.values()].map((spellings) => display(commonest(spellings))).sort((a, b) => a.localeCompare(b)),
    ])
  );
  // price bands that have at least one product, cheapest first
  options.price = PRICE_BANDS
    .filter(({ min, max }) => price.some(({ _id }) => typeof _id === 'number' && _id >= min && _id < max))
    .map((band) => band.label);
  return options;
}
