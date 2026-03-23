export interface Product {
  id?: string;
  name: string;
  category: string;
  image?: string;
  featured: boolean;
  rating?: number;
  reviews?: number;
  source_place?: string;
  vendor?: string;
  created_at?: string;
  // Embedded variants provided by /api/products for guest/non-admin views
  variants?: ProductVariant[];
  // Derived metrics (enrichment step) - optional
  minPrice?: number;
  totalStock?: number;
}

export interface ProductVariant {
  id?: string;
  product_id?: string;
  size: string;
  color: string;
  stock: number;
  original_price: number;
  discount: number;
  price?: number;
  sku?: string;
  created_at?: string;
  // Array of image URLs stored in Supabase Storage bucket (e.g., 'product-images')
  images?: string[];
  // Folder base URL for this color's images (if provided). If absent, fall back to product.image root.
  image_folder?: string;
}


export interface CustomerProfile {
  id: string;
  // For registered users this matches auth user id; for guests may be null
  user_id?: string | null;
  email: string;
  name?: string;
  phone?: string;
  address?: string;
  city?: string;
  pincode?: string;
  is_guest?: boolean; // Flag distinguishing guest profiles
  created_at?: string;
  updated_at?: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'shipped' | 'delivered' | 'cancelled';

export interface OrderItem {
  id?: string;
  order_id?: string;
  product_id: string;
  variant_id?: string | null;
  product_name: string;
  size?: string;
  color?: string;
  quantity: number;
  unit_price: number;
  subtotal?: number;
}

export interface OrderRecord {
  id: string;
  customer_id?: string | null;
  guest_name?: string;
  guest_email?: string;
  guest_phone?: string;
  guest_address?: string;
  guest_city?: string;
  guest_pincode?: string;
  notes?: string;
  status: OrderStatus;
  total: number;
  currency: string;
  created_at: string;
  updated_at?: string;
  stock_applied?: boolean; // indicates variant stock already decremented
  items?: OrderItem[];
}

export interface CheckoutFormData {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  pincode: string;
  notes?: string;
}
