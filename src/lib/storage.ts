import { normalizeImageMimeType, validateImageFile } from './geo';
import { supabase } from './supabase';

export type StorageBucket =
  | 'product-images'
  | 'business-images'
  | 'customer-order-photos'
  | 'avatars';

export interface UploadedImageResult {
  storagePath: string;
  publicUrl: string;
}

/**
 * Uploads an image into Supabase Storage scoped to the authenticated user's folder.
 */
export async function uploadImageToStorage(
  bucket: StorageBucket,
  userId: string,
  file: File,
  subfolder = ''
): Promise<UploadedImageResult> {
  const validationError = validateImageFile(file);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = file.name.split('.').pop()?.toLowerCase() || 'jpg';
  const cleanName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
  const pathParts = [userId, subfolder, cleanName].filter(Boolean);
  const storagePath = pathParts.join('/');
  const contentType = normalizeImageMimeType(file) || 'image/jpeg';

  const { error: uploadError } = await supabase.storage
    .from(bucket)
    .upload(storagePath, file, {
      cacheControl: '3600',
      upsert: false,
      contentType,
    });

  if (uploadError) {
    throw new Error(uploadError.message);
  }

  const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);

  return {
    storagePath,
    publicUrl: data.publicUrl,
  };
}

export async function removeImageFromStorage(
  bucket: StorageBucket,
  storagePath: string
): Promise<void> {
  if (!storagePath) return;
  const { error } = await supabase.storage.from(bucket).remove([storagePath]);
  if (error) {
    throw new Error(error.message);
  }
}
