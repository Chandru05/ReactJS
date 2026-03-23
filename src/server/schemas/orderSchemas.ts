import { z } from 'zod';

export const orderItemSchema = z.object({
  product_id: z.string().min(1),
  variant_id: z.string().uuid().optional().or(z.null()),
  product_name: z.string().min(1),
  size: z.string().optional(),
  color: z.string().optional(),
  quantity: z.number().int().positive(),
  unit_price: z.number().nonnegative(),
});

export const placeOrderSchema = z.object({
  mode: z.enum(['guest','register','existing']),
  customer_id: z.string().uuid().optional().or(z.null()),
  guest: z.object({
    name: z.string().min(1),
    email: z.string().email(),
    phone: z.string().min(3),
    address: z.string().min(3),
    city: z.string().min(1),
    pincode: z.string().min(3)
  }).optional(),
  items: z.array(orderItemSchema).min(1),
  notes: z.string().max(500).optional(),
  total: z.number().nonnegative(),
  currency: z.string().min(1).optional()
}).refine((data: any) => data.customer_id || data.guest, {
  message: 'Either customer_id or guest info required',
  path: ['guest']
});

export const statusChangeSchema = z.object({
  status: z.enum(['pending','confirmed','shipped','delivered','cancelled'])
});

export type PlaceOrderDTO = z.infer<typeof placeOrderSchema>;
export type StatusChangeDTO = z.infer<typeof statusChangeSchema>;
