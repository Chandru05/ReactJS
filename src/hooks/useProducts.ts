'use client';

import { useEffect, useState } from 'react';
import { supabase } from '@/lib/supabase';
import { Product, ProductVariant } from '@/components/types';

export function useProducts() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchProducts = async () => {
      try {
        const res = await fetch('/api/products', { cache: 'no-store' });
        if (res.ok) {
          const json = await res.json();
          // Preserve embedded variants for guest users (non-admin) so UI can render size/color/stock
          setProducts(json.map((p: any) => ({
            id: p.id,
            name: p.name,
            category: p.category,
            image: p.image,
            featured: p.featured,
            rating: p.rating,
            reviews: p.reviews,
            source_place: p.source_place,
            vendor: p.vendor,
            created_at: p.created_at,
            variants: (p.variants || []).map((v: any) => ({
              id: v.id,
              product_id: v.product_id,
              size: v.size,
              color: v.color,
              stock: v.stock,
              original_price: v.original_price,
              discount: v.discount,
              price: v.price,
              sku: v.sku,
              created_at: v.created_at,
              images: v.images || [],
              image_folder: v.image_folder || null,
            })) as ProductVariant[]
          })) as Product[]);
        } else {
          // fallback to direct supabase if API fails
          const { data } = await supabase.from('products').select('*');
          if (data) setProducts(data as any);
        }
      } catch (e) {
        const { data } = await supabase.from('products').select('*');
        if (data) setProducts(data as any);
      } finally {
        setLoading(false);
      }
    };

    fetchProducts();

    // Real-time subscription
    const channel = supabase
      .channel('products')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'products' },
        (payload) => {
          console.log("Realtime change:", payload);
          if (payload.eventType === "INSERT") {
            setProducts(prev => [...prev, { ...(payload.new as Product), variants: [] }]);
          }
          if (payload.eventType === "UPDATE") {
            setProducts(prev =>
              prev.map(p => (p.id === payload.new.id ? { ...(payload.new as Product), variants: p.variants } : p))
            );
          }
          if (payload.eventType === "DELETE") {
            setProducts(prev => prev.filter(p => p.id !== payload.old.id));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  return { products, setProducts };
}
