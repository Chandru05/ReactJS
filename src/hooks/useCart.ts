'use client';
import { useState } from 'react';
// Expect product passed to addToCart to optionally include variants or at least a matching variant's stock & price.

export function useCart() {
  const [cart, setCart] = useState<any[]>([]);
  
  const addToCart = (product:any, size:string, color:string, quantity = 1) => {
    setCart(prev => {
      const existingItem = prev.find(item => 
        item.id === product.id && item.size === size && item.color === color
      );
  const variant = product.productVariants?.find?.((v:any)=> v.size === size && v.color === color) || product.product_variants?.find?.((v:any)=> v.size === size && v.color === color);
      const stock = variant?.stock ?? product.stock ?? 0;
      const effectivePrice = variant?.price ?? (variant ? (variant.original_price - (variant.original_price * (variant.discount||0)/100)) : product.price);
      
      if (existingItem) {
        return prev.map(item => {
          if (item.id === product.id && item.size === size && item.color === color) {
            const newQty = Math.min(item.quantity + quantity, stock || item.quantity + quantity); // if stock=0 treat unlimited? else clamp
            return { ...item, quantity: newQty, price: effectivePrice ?? item.price, variant_id: variant?.id || item.variant_id };
          }
          return item;
        });
      }
      
      return [...prev, { ...product, size, color, quantity: Math.min(quantity, stock || quantity), price: effectivePrice ?? product.price, variant_id: variant?.id }];
    });
  };
  
  const updateQuantity = (productId:number, size:string, color:string, quantity:number) => {
    setCart(prev => prev.map(item => {
      if (item.id === productId && item.size === size && item.color === color) {
        // Attempt to find stock from item or embedded variant
        const stock = item.stock ?? item.productVariants?.find?.((v:any)=> v.size===size && v.color===color)?.stock ?? item.product_variants?.find?.((v:any)=> v.size===size && v.color===color)?.stock;
        const capped = stock ? Math.min(quantity, stock) : quantity;
        return { ...item, quantity: capped };
      }
      return item;
    }).filter(item => item.quantity > 0));
  };
  
  const removeFromCart = (productId:number, size:string, color:string) => {
    setCart(prev => prev.filter(item => 
      !(item.id === productId && item.size === size && item.color === color)
    ));
  };
  
  const getCartTotal = () => {
    return cart.reduce((total, item) => {
      const unit = Number(item.price) || 0;
      const qty = Number(item.quantity) || 0;
      return total + unit * qty;
    }, 0);
  };
  
  const getCartCount = () => {
    return cart.reduce((count, item) => count + item.quantity, 0);
  };
  
  return { cart, addToCart, updateQuantity, removeFromCart, getCartTotal, getCartCount };
};