// The stock availability choice on the listing pages. It lives in the URL as ?stock=…;
// "all" is the default and is left out.

export const STOCK_OPTIONS = [
  { value: 'all', label: 'All Products' },
  { value: 'in-stock', label: 'In Stock' },
  { value: 'out-of-stock', label: 'Out of Stock' },
];

export const parseStock = (value) => (value === 'in-stock' || value === 'out-of-stock' ? value : 'all');

// undefined leaves the page's usual "no results" text in place
export const stockEmptyMessage = (stock) => ({
  'in-stock': 'None of these products are in stock right now.',
  'out-of-stock': 'None of these products are out of stock right now.',
}[stock]);
