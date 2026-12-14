// Pure mapping from a Product document to a Merchant API v1 ProductInput.
// Only data that exists on the product is sent; nothing is made up.

// IDs from https://www.google.com/basepages/producttype/taxonomy-with-ids.en-US.txt
const GOOGLE_CATEGORIES = {
  sunglasses: '178', // Apparel & Accessories > Clothing Accessories > Sunglasses
  eyeglasses: '524', // Health & Beauty > Personal Care > Vision Care > Eyeglasses
};

const GENDERS = { man: 'MALE', men: 'MALE', woman: 'FEMALE', women: 'FEMALE', unisex: 'UNISEX' };

const text = (value) => String(value ?? '').replace(/\s+/g, ' ').trim();

const attribute = (product, name) => {
  const all = [
    ...(product.frameAttributes || []),
    ...(product.lensAttributes || []),
    ...(product.generalAttributes || []),
  ];
  return text(all.find((a) => text(a.name).toLowerCase() === name.toLowerCase())?.value);
};

const isHttps = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname);
  } catch {
    return false;
  }
};

export const isPublished = (product) => String(product.isSellable).toLowerCase() !== 'false';

// Mirrors the storefront: with sizes, a product is buyable only if some size has stock.
// Without sizes or stock rows, inventory is not tracked and the site still sells it.
export const getAvailability = (product, untrackedAvailability) => {
  const hasSizes = product.size?.length > 0;
  const stock = product.stock || [];
  if (!hasSizes && stock.length === 0) return untrackedAvailability;
  return stock.some((qty) => Number(qty) > 0) ? 'IN_STOCK' : 'OUT_OF_STOCK';
};

const buildTitle = (product) => {
  const parts = [product.brand, product.modelName, product.modelCode, product.modelTitle, product.category]
    .map(text)
    .filter(Boolean);
  // Some products use the model code as their name; do not repeat it.
  return [...new Set(parts)].join(' ').slice(0, 150);
};

export const mapProductToMerchant = (product, config) => {
  const errors = [];
  const warnings = [];
  const offerId = String(product._id);

  const title = buildTitle(product);
  const description = String(product.description ?? '').trim().slice(0, 5000);
  const brand = text(product.brand);
  const link = config.storeBaseUrl
    ? config.storeBaseUrl + config.productPathTemplate.replace(/\{(slug|id)\}/g, offerId)
    : '';
  const rawImages = (product.images || []).map((i) => text(typeof i === 'string' ? i : i?.url)).filter(Boolean);
  const images = [...new Set(rawImages.filter(isHttps))];
  const price = Number(product.price);

  if (!text(product.modelName)) errors.push('Missing product name');
  if (!description) errors.push('Missing description');
  if (!brand) errors.push('Missing brand');
  if (!isHttps(link)) errors.push('Product link must be a public https URL (check STORE_BASE_URL)');
  if (images.length === 0) errors.push('No valid https image URL');
  if (!Number.isFinite(price) || price <= 0) errors.push('Price must be greater than 0');
  if (rawImages.some((url) => !isHttps(url))) warnings.push('Some image URLs are invalid and were left out');

  const attributes = {
    title,
    description,
    link,
    imageLink: images[0],
    availability: getAvailability(product, config.untrackedStockAvailability),
    condition: 'NEW',
    // The price shown on the product page. India requires tax-inclusive prices.
    price: {
      amountMicros: String(Math.round((price || 0) * 1_000_000)),
      currencyCode: config.currency,
    },
    brand,
  };

  if (images.length > 1) attributes.additionalImageLinks = images.slice(1, 11);

  const category = text(product.category);
  if (category) {
    attributes.productTypes = [category];
    const googleCategory = GOOGLE_CATEGORIES[category.toLowerCase()];
    if (googleCategory) attributes.googleProductCategory = googleCategory;
    else warnings.push(`No Google product category mapped for "${category}"`);
  }

  const color = attribute(product, 'Frame Color');
  if (color) attributes.color = color.slice(0, 100);

  const material = attribute(product, 'Frame Material');
  if (material) attributes.material = material.slice(0, 200);

  // One offer can carry one size. Lists such as "XXS, S" are left out.
  const size = product.size?.length === 1 ? text(product.size[0]) : product.size?.length ? '' : attribute(product, 'Exact Size');
  if (size && !size.includes(',')) attributes.size = size;

  const gender = text(product.gender).toLowerCase();
  if (GENDERS[gender]) attributes.gender = GENDERS[gender];
  if (gender === 'kids') attributes.ageGroup = 'KIDS';

  // Colour variants of one model share the model code.
  if (text(product.modelCode)) attributes.itemGroupId = text(product.modelCode).slice(0, 50);

  // The schema has no barcode fields; admins can add them as general attributes.
  const gtin = attribute(product, 'GTIN');
  const mpn = attribute(product, 'MPN');
  if (gtin) {
    if (/^(\d{8}|\d{12,14})$/.test(gtin)) attributes.gtins = [gtin];
    else warnings.push('GTIN ignored: it must be 8, 12, 13 or 14 digits');
  }
  if (mpn) attributes.mpn = mpn.slice(0, 70);
  if (!gtin && !mpn) warnings.push('No GTIN or MPN: Google may limit this listing');

  return {
    offerId,
    errors,
    warnings,
    productInput: {
      offerId,
      contentLanguage: config.contentLanguage,
      feedLabel: config.feedLabel,
      productAttributes: attributes,
    },
  };
};
