// Product photos are uploaded as multi-megabyte PNGs. Cloudinary can serve a resized copy in
// WebP/AVIF from the same address; the product page and zoom keep using the original.

// Only plain uploaded addresses (".../image/upload/v123/...") are rewritten.
const UPLOAD = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(v\d+\/.+)$/;

export const resizedImage = (url, width) => {
  const match = typeof url === 'string' && UPLOAD.exec(url);
  return match ? `${match[1]}c_limit,w_${width},f_auto,q_auto/${match[2]}` : url;
};

export const imageSrcSet = (url, widths) => (typeof url === 'string' && UPLOAD.test(url)
  ? widths.map((width) => `${resizedImage(url, width)} ${width}w`).join(', ')
  : undefined);

// The product card's picture: the widths offered, and how wide a card is at each breakpoint.
export const CARD_WIDTHS = [240, 360, 480, 720];
export const CARD_SIZES = '(min-width: 1280px) 19vw, (min-width: 1024px) 25vw, (min-width: 768px) 75vw, 45vw';
