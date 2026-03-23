import { z } from 'zod';

export const productVariantInputSchema = z.object({
  id: z.string().uuid().optional(), // present only for updates
  size: z.string().min(1),
  color: z.string().min(1),
  stock: z.number().int().nonnegative(),
  original_price: z.number().positive(),
  discount: z.number().int().min(0).max(100),
  sku: z.string().max(120).optional().nullable(),
  images: z.array(z.string().url()).optional().nullable(), // array of image URLs
  image_folder: z.string().url().optional().nullable(), // base folder URL for color images
});

export const createProductSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  image: z.string().url().optional().nullable(),
  featured: z.boolean().default(false),
  rating: z.number().optional().nullable(),
  reviews: z.number().optional().nullable(),
  source_place: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  variants: z.array(productVariantInputSchema).min(1, 'At least one variant required'),
});

// Update: all top-level product fields optional except id; variants array provided for full replacement/diff logic
export const updateProductSchema = z.object({
  id: z.string().uuid(),
  name: z.string().min(1).optional(),
  category: z.string().min(1).optional(),
  image: z.string().url().optional().nullable(),
  featured: z.boolean().optional(),
  rating: z.number().optional().nullable(),
  reviews: z.number().optional().nullable(),
  source_place: z.string().optional().nullable(),
  vendor: z.string().optional().nullable(),
  variants: z.array(productVariantInputSchema).min(0)
});

export const bulkUpsertVariantsSchema = z.object({
  product_id: z.string().uuid(),
  variants: z.array(productVariantInputSchema).min(1)
});

export type CreateProductDTO = z.infer<typeof createProductSchema>;
export type UpdateProductDTO = z.infer<typeof updateProductSchema>;