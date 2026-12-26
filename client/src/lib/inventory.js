// Stock rules for the storefront. These only drive the UI (disabled buttons, limits, messages);
// the server re-checks every quantity against the live stock.
//
// Products keep stock in two parallel arrays: size[i] has stock[i] units. A product with no
// sizes and no stock rows has nothing to sell, so it is out of stock.

export const MAX_LINE_QUANTITY = 99;

const units = (value) => Math.max(0, Math.floor(Number(value) || 0));

export const hasSizes = (product) => (product?.size?.length ?? 0) > 0;

export const isSellable = (product) => String(product?.isSellable).toLowerCase() !== 'false';

// [{ size, stock, inStock, low }] for sized products
export const sizeOptions = (product) =>
  hasSizes(product)
    ? product.size.map((size, index) => {
        const stock = units(product.stock?.[index]);
        return { size, stock, inStock: stock > 0, low: stock > 0 && stock <= 5 };
      })
    : [];

// Units available for a choice. undefined means a size is still needed.
export const stockFor = (product, size) => {
  if (hasSizes(product)) {
    if (!size) return undefined;
    const index = product.size.indexOf(size);
    return index === -1 ? 0 : units(product.stock?.[index]);
  }
  return units(product?.stock?.[0]);
};

// Everything sold out? (sized: every size is at 0; sizeless: tracked and 0)
export const isSoldOut = (product) => {
  if (hasSizes(product)) return sizeOptions(product).every((o) => !o.inStock);
  return stockFor(product, null) === 0;
};

// How many more can be added, given what the cart already holds. null = no stock limit.
export const maxAddable = (product, size, inCart = 0) => {
  const stock = stockFor(product, size);
  if (stock === undefined) return undefined;
  const cap = MAX_LINE_QUANTITY - inCart;
  return Math.max(0, stock === null ? cap : Math.min(stock - inCart, cap));
};

export const cartQuantity = (cart, productId, size) =>
  (cart || [])
    .filter((line) => String(line.productId?._id || line.productId) === String(productId) && (line.size || null) === (size || null))
    .reduce((sum, line) => sum + line.quantity, 0);

// "Only 3 items available in this size." (and what the cart already holds)
export const limitMessage = (stock, inCart, hasSize) => {
  if (stock === null || stock === undefined) return '';
  if (stock === 0) return hasSize ? 'This size is out of stock.' : 'Out of stock.';
  const where = hasSize ? ' in this size' : '';
  const base = `Only ${stock} ${stock === 1 ? 'item is' : 'items are'} available${where}.`;
  return inCart > 0 ? `${base} You already have ${inCart} in your cart.` : base;
};
