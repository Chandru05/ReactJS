# Copilot Instructions for happyfashion

## Project Overview
- This is a Next.js (App Router) e-commerce project with TypeScript
- Uses Supabase for backend (database + real-time subscriptions)
- Product-Variant relational model: `Product` (parent) → `ProductVariant[]` (children via `product_id` FK)
- Global state managed via custom hooks (`useProducts`, `useCart`, `useAuth`)

## Key Architecture Patterns
- **Database Schema:**
  - `products` table: core product info (name, category, image, featured, etc.)
  - `product_variants` table: size, color, stock, pricing per product (FK: `product_id`)
  - `price` column in variants is computed by DB: `(original_price - ((original_price * discount) / 100))`
- **Component Structure:**
  - `src/components/` organized by feature (admin/, auth/, cart/, products/)
  - `ProductCard` requires both `product` and `productVariants[]` props
- **Data Flow:**
  - Fetch products via `useProducts` hook with Supabase real-time subscription
  - Fetch variants separately and filter by `product_id` when displaying
  - Always pass `productVariants.filter(v => v.product_id === product.id)` to `ProductCard`

## Critical Implementation Rules
- **Never send `price` field in INSERT/UPSERT**: DB computes it automatically
- **Always exclude `id` when inserting new products**: Let DB auto-generate
- **For variants upsert**: Include `id` only for updates, omit for new variants
- **AdminDashboard**: Pass `allVariants` prop and filter for each product form
- **Real-time updates**: Use optimistic updates + Supabase real-time subscriptions

## Common Patterns
```tsx
// Fetch variants in main component
const [variants, setVariants] = useState<ProductVariant[]>([]);
useEffect(() => {
  // Fetch variants + real-time subscription
}, []);

// Pass to ProductCard
<ProductCard 
  product={product}
  productVariants={variants.filter(v => v.product_id === product.id)}
/>

// Insert product (exclude id, price)
const { id, ...productWithoutId } = product;
await supabase.from("products").insert([productWithoutId]);

// Upsert variants (exclude price)
const payload = variants.map(v => ({
  product_id: productId,
  size: v.size,
  // ... other fields except price
}));
```

## Debugging Tips
- Empty upsert error `{}` = missing required fields or invalid payload
- Products not showing real-time = missing variant fetch/subscription
- Constraint violations = sending computed fields (price) or duplicate entries

---
For development: `npm run dev` | Main entry: `src/app/page.tsx`