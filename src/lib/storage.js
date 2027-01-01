import { compressPolishPhoto } from './images.js';

const BUCKET = 'polish-photos';

/**
 * Compress a photo in the browser to two WebP sizes (thumb + full)
 * and upload both to the `polish-photos` Supabase Storage bucket.
 * Paths are scoped to `<ownerId>/...` to satisfy RLS policies.
 */
export async function uploadTwoSizePhoto(supabase, ownerId, file, folder = 'polishes') {
  const { thumb, full } = await compressPolishPhoto(file);
  const id = crypto.randomUUID();
  const base = `${ownerId}/${folder}/${id}`;
  const thumbPath = `${base}_thumb.${thumb.ext}`;
  const fullPath = `${base}_full.${full.ext}`;

  const [thumbRes, fullRes] = await Promise.all([
    supabase.storage.from(BUCKET).upload(thumbPath, thumb.blob, {
      contentType: thumb.ext === 'webp' ? 'image/webp' : 'image/jpeg',
      upsert: false
    }),
    supabase.storage.from(BUCKET).upload(fullPath, full.blob, {
      contentType: full.ext === 'webp' ? 'image/webp' : 'image/jpeg',
      upsert: false
    })
  ]);

  if (thumbRes.error) throw thumbRes.error;
  if (fullRes.error) throw fullRes.error;

  const { data: thumbUrlData } = supabase.storage.from(BUCKET).getPublicUrl(thumbPath);
  const { data: fullUrlData } = supabase.storage.from(BUCKET).getPublicUrl(fullPath);

  return {
    thumbPath,
    thumbUrl: thumbUrlData.publicUrl,
    fullPath,
    fullUrl: fullUrlData.publicUrl
  };
}
