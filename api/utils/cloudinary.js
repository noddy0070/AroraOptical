import { v2 as cloudinary } from 'cloudinary';
import dotenv from 'dotenv';

dotenv.config();

const cloudName = process.env.CLOUDINARY_CLOUD_NAME || 'dohfbsepn';

cloudinary.config({
  cloud_name: cloudName,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

export const deleteCloudinaryImageByUrl = async (imageUrl) => {
  if (!imageUrl) return;

  let url;
  try {
    url = new URL(imageUrl);
  } catch {
    return;
  }

  if (url.protocol !== 'https:' || url.hostname !== 'res.cloudinary.com') return;

  const prefix = `/${cloudName}/image/upload/`;
  if (!url.pathname.startsWith(prefix)) return;

  if (!process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    throw new Error('Cloudinary credentials are not configured.');
  }

  const uploadedPath = url.pathname.slice(prefix.length);
  const segments = uploadedPath.split('/');
  const versionIndex = segments.findIndex((segment) => /^v\d+$/.test(segment));
  if (versionIndex === -1 || versionIndex === segments.length - 1) return;

  const publicId = segments
    .slice(versionIndex + 1)
    .join('/')
    .replace(/\.[^.]+$/, '');
  if (!publicId) return;

  const result = await cloudinary.uploader.destroy(publicId, { resource_type: 'image' });
  if (!['ok', 'not found'].includes(result.result)) {
    throw new Error(`Cloudinary did not delete the prescription image (${result.result}).`);
  }
};
