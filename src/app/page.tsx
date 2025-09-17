'use client';

import React, { useState, useEffect, useMemo } from 'react';

import Header from '@/components/layout/Header';

import { CheckoutFormData, Product, Order, Customer, ProductVariant } from '@/components/types';
import AdminDashboard from '@/components/admin/AdminDashboard';
import LoginModal from '@/components/auth/LoginModal';

import CheckoutForm from '@/components/cart/CheckoutForm';
import CartSidebar from '@/components/cart/CartSidebar';

import ProductCard from '@/components/products/ProductCard';

import { useAuth } from '@/hooks/useAuth';
import { useCart } from '@/hooks/useCart';
import { Filter, X } from 'lucide-react';
import { useProducts } from '@/hooks/useProducts';

import { supabase } from '@/lib/supabase';

// Mock data for development
const categories = [
  { id: 1, name: 'Dresses', slug: 'dresses', count: 45 },
  { id: 2, name: 'Tops', slug: 'tops', count: 32 },
  { id: 3, name: 'Bottoms', slug: 'bottoms', count: 28 },
  { id: 4, name: 'Ethnic Wear', slug: 'ethnic', count: 38 },
  { id: 5, name: 'Western Wear', slug: 'western', count: 42 }
];


const mockOrders: Order[] = [
  {
    id: 'ORD-001',
    customerName: 'Priya Sharma',
    email: 'priya@example.com',
    total: 5998,
    status: 'pending',
    date: '2024-08-24',
    items: [
      { productId: 1, name: 'Floral Summer Dress', quantity: 2, price: 2999 }
    ]
  },
  {
    id: 'ORD-002',
    customerName: 'Anita Kumar',
    email: 'anita@example.com',
    total: 3798,
    status: 'confirmed',
    date: '2024-08-23',
    items: [
      { productId: 2, name: 'Casual Cotton Top', quantity: 1, price: 1299 },
      { productId: 3, name: 'High Waist Jeans', quantity: 1, price: 2499 }
    ]
  }
];

const mockCustomers: Customer[] = [
  {
    id: 'CUST-001',
    name: 'Priya Sharma',
    email: 'priya@example.com',
    created_at: '2024-08-24',
  }
];


// Main App Component
const App = () => {
  const [currentView, setCurrentView] = useState('shop');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isLoginOpen, setIsLoginOpen] = useState(false);
  const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const { products, setProducts } = useProducts();
  const [orders, setOrders] = useState<Order[]>(mockOrders);
  const [customers] = useState<Customer[]>(mockCustomers);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [variants, setVariants] = useState<ProductVariant[]>([])
  const [sortOption, setSortOption] = useState<string>('');
  const [variantsLoading, setVariantsLoading] = useState<boolean>(true);
  const [toasts, setToasts] = useState<{ id: string; type: 'success' | 'error' | 'info' | 'warning'; message: string }[]>([]);

  const addToast = (type: 'success' | 'error' | 'info' | 'warning', message: string, ttl = 3500) => {
    const id = typeof crypto !== 'undefined' && (crypto as any).randomUUID ? (crypto as any).randomUUID() : Math.random().toString(36).slice(2);
    setToasts(prev => [...prev, { id, type, message }]);
    setTimeout(() => setToasts(prev => prev.filter(t => t.id !== id)), ttl);
  };

  
  const { cart, addToCart, updateQuantity, removeFromCart, getCartTotal, getCartCount } = useCart();
  const { user, isAdmin, login, logout } = useAuth();
  // Fetch variants and subscribe on mount
  useEffect(() => {
    const load = async () => {
      setVariantsLoading(true);
      const { data, error } = await supabase.from('product_variants').select('*');
      if (error) {
        console.error('fetch variants error', error);
        addToast('error', 'Failed to load variants');
      } else if (data) {
        setVariants(data as ProductVariant[]);
      }
      setVariantsLoading(false);
    };
    load();
    const channel = supabase
      .channel('rt-product-variants')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'product_variants' }, (payload) => {
        setVariants(prev => {
          if (payload.eventType === 'DELETE') {
            return prev.filter(v => v.id !== (payload.old as any).id);
          }
          const newRow = payload.new as any;
          const idx = prev.findIndex(v => v.id === newRow.id);
          if (idx === -1) return [...prev, newRow];
          const copy = [...prev];
          copy[idx] = newRow;
          return copy;
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // Derived product metrics based on current variant list
  const enrichedProducts = useMemo(() => {
    return products.map(p => {
      const pv = variants.filter(v => v.product_id === p.id);
      if (pv.length === 0) return p;
      let minPrice: number | undefined = undefined;
      let totalStock = 0;
      pv.forEach(v => {
        const effPrice = v.price ?? (v.original_price - (v.original_price * (v.discount / 100)));
        if (effPrice !== undefined && (minPrice === undefined || effPrice < minPrice)) {
          minPrice = effPrice;
        }
        totalStock += v.stock ?? 0;
      });
      return { ...p, minPrice, totalStock } as Product & { minPrice?: number; totalStock?: number };
    });
  }, [products, variants]);
  
  // const filteredProducts = selectedCategory === 'all' 
  //   ? products 
  //   : products.filter(product => product.category.toLowerCase().includes(selectedCategory.toLowerCase()));

// Visible products pipeline: enrich -> filter by category & search -> sort
const visibleProducts = useMemo(() => {
  const list = enrichedProducts ?? products;
  const lowered = searchQuery.toLowerCase();
  let filtered = list.filter(p => {
    const matchesSearch = p.name.toLowerCase().includes(lowered) || p.category.toLowerCase().includes(lowered);
    const matchesCategory = selectedCategory === 'all' || p.category.toLowerCase().includes(selectedCategory.toLowerCase());
    return matchesSearch && matchesCategory;
  });
  switch (sortOption) {
    case 'price-asc':
      filtered = filtered.slice().sort((a: any, b: any) => (a.minPrice ?? Infinity) - (b.minPrice ?? Infinity));
      break;
    case 'price-desc':
      filtered = filtered.slice().sort((a: any, b: any) => (b.minPrice ?? -1) - (a.minPrice ?? -1));
      break;
    case 'newest':
      filtered = filtered.slice().sort((a: any, b: any) => new Date(b.created_at ?? 0).getTime() - new Date(a.created_at ?? 0).getTime());
      break;
    case 'best-rated':
      filtered = filtered.slice().sort((a: any, b: any) => (b.rating ?? 0) - (a.rating ?? 0));
      break;
    default:
      break;
  }
  return filtered;
}, [enrichedProducts, products, searchQuery, selectedCategory, sortOption]);
  
  const handleAddToCart = (product: Product, size: string, color: string) => {
    addToCart(product, size, color);
    addToast('success', `Added ${product.name} (${size}/${color}) to cart`);
  };
  
  const handleCheckout = (orderData: CheckoutFormData) => {
    const newOrder: Order = {
      id: `ORD-${String(orders.length + 1).padStart(3, '0')}`,
      customerName: orderData.name,
      email: orderData.email,
      // phone: orderData.phone,
      //address: `${orderData.address}, ${orderData.city}, ${orderData.pincode}`,
      total: getCartTotal(),
      status: 'pending',
      date: new Date().toISOString().split('T')[0],
      items: cart.map(item => ({
        productId: item.id,
        name: item.name,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
        price: item.price
      })),
      //notes: orderData.notes
    };
    
    setOrders(prev => [...prev, newOrder]);
    
    // Clear cart after successful order
    cart.forEach(item => removeFromCart(item.id, item.size, item.color));
    
    setIsCheckoutOpen(false);
    
    addToast('success', `Order ${newOrder.id} placed successfully`);
  };

// Add Product
const handleAddProduct = async (product: Product, variants: ProductVariant[]) => {
  // add product
  const {id, ...productWithoutId} = product;
  const { data: productData, error: pErr } = await supabase
  .from("products")
  .insert([productWithoutId])
  .select()
  .single();

  if (pErr) {
    console.error("Error adding product:", pErr.message);
    return;
  }

  const prodId = productData.id;

    const variantsPayload = variants.map(v => ({
    id: v.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
    product_id: prodId,
    size: v.size,
    color: v.color,
    stock: v.stock,
    original_price: v.original_price,
    discount: v.discount,
    sku: v.sku ?? null,
  }));

  if(!prodId) {
    console.error("Product ID is missing for variant upload.");
    return;
  }
  if(variantsPayload.length === 0) {
    console.warn("No variants to upload for this product.");
    return;
  }

  const { error: vErr, data: insertedVariants } = await supabase
    .from('product_variants')
    .upsert(variantsPayload, { ignoreDuplicates: false })
    .select();

  if (vErr) {
      if (vErr.code === '23505') { // Unique constraint violation
      alert('This product variant already exists!');
    } else {
      console.error('Error:', vErr.message);
    }
    return;
  }

  // Optimistically update local state
  setProducts(prev => [...prev, productData]);
  if (insertedVariants) {
    setVariants(prev => [...prev, ...insertedVariants]);
  }
};

// Update Product
const handleUpdateProduct = async (product: Product, incomingVariants: ProductVariant[]): Promise<void> => {
  // update product
  const { data: updatedProduct, error: puErr } = await supabase
    .from('products')
    .update({
      name: product.name,
      category: product.category,
      image: product.image,
      featured: product.featured ?? false,
      rating: product.rating ?? 0,
      reviews: product.reviews ?? 0,
      source_place: (product as any).source_place ?? null,
      vendor: (product as any).vendor ?? null
    })
    .eq('id', product.id)
    .select()
    .single();

  if (puErr) {
    console.error('product update err', puErr);
    return;
  }

  // Determine deletions (variants removed in form)
  const existingForProduct: ProductVariant[] = variants.filter(v => v.product_id === product.id);
  const incomingKeySet = new Set(incomingVariants.map(v => `${v.size}|||${v.color}`));
  const toDeleteIds = existingForProduct
    .filter((v: ProductVariant) => !incomingKeySet.has(`${v.size}|||${v.color}`))
    .map((v: ProductVariant) => v.id)
    .filter(Boolean) as string[];

  console.log('[Variant Update] existing ids:', existingForProduct.map(v => v.id));
  console.log('[Variant Update] incoming keys:', Array.from(incomingKeySet));
  console.log('[Variant Update] toDeleteIds:', toDeleteIds);

  if (toDeleteIds.length > 0) {
    const { error: delErr } = await supabase.from('product_variants').delete().in('id', toDeleteIds);
    if (delErr) {
      console.error('variant delete err', delErr);
      addToast('error', 'Failed removing some variants');
    } else {
      setVariants(prev => prev.filter(v => !toDeleteIds.includes(v.id!)));
    }
  }

  // Deduplicate incoming (size,color)
  const seen = new Set<string>();
  const variantsPayload = incomingVariants.filter(v => {
    const key = `${v.size}|||${v.color}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  }).map(v => ({
    id: v.id || (typeof crypto !== 'undefined' && crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2)),
    product_id: product.id,
    size: v.size,
    color: v.color,
    stock: v.stock,
    original_price: v.original_price,
    discount: v.discount,
    sku: v.sku ?? null,
  }));

  // Skip if no variants to upsert
  if (variantsPayload.length === 0) {
    console.warn("No variants to update for this product.");
    addToast('info', 'Product updated (no variants remain)');
    return;
  }

  // Debug: log the payload being sent
  console.log('Upserting variants payload:', variantsPayload);

  const { error: vErr, data: upserted } = await supabase
    .from('product_variants')
    .upsert(variantsPayload, { ignoreDuplicates: false })
    .select();

  if (vErr) {
    console.error('variants upsert err', vErr);
    console.error('Full error object:', JSON.stringify(vErr, null, 2));
    return;
  }

  // Optimistically update the local products list
  setProducts(prev => prev.map(p => (p.id === product.id ? { ...p, ...updatedProduct } : p)));

  // Merge updated variants into local variant state
  if (upserted && Array.isArray(upserted)) {
    setVariants(prev => {
      const map = new Map<string, ProductVariant>();
      // existing
      prev.forEach(v => map.set(v.id ? v.id : `${v.product_id}-${v.size}-${v.color}`, v));
      (upserted as ProductVariant[]).forEach((v: ProductVariant) => map.set(v.id ? v.id : `${v.product_id}-${v.size}-${v.color}`, v));
      return Array.from(map.values());
    });
  }
  if (seen.size < incomingVariants.length) {
    addToast('warning', 'Duplicate variant entries were ignored');
  }
  addToast('success', 'Product updated');
};

// Delete Product
const handleDeleteProduct = async (id: string) => {
  const { error } = await supabase
    .from("products")
    .delete()
    .eq("id", id);

  if (error) {
    console.error("Error deleting product:", error.message);
    return;
  }

  setProducts(prev => prev.filter(p => p.id !== id));
};
  
  if (isAdmin && currentView === 'admin') {
    return (
      <div className="min-h-screen bg-gray-50">
        <Header 
          user={user} 
          isAdmin={isAdmin} 
          logout={() => {
            logout();
            setCurrentView('shop');
          }} 
          cartCount={getCartCount()}
          onCartClick={() => setIsCartOpen(true)}
          onMenuClick={() => setIsMobileMenuOpen(true)}
          onLoginClick={() => setIsLoginOpen(true)}
          searchQuery={searchQuery}                   
         setSearchQuery={setSearchQuery} 
        />
        <AdminDashboard 
          orders={orders}
          products={enrichedProducts}
          customers={customers}
          onAddProduct={handleAddProduct}
          onUpdateProduct={handleUpdateProduct}
          onDeleteProduct={handleDeleteProduct} 
          allVariants={variants} />
      </div>
    );
  }
  
  return (
    <div className="min-h-screen bg-gray-50">
      <Header 
        user={user} 
        isAdmin={isAdmin} 
        logout={logout} 
        cartCount={getCartCount()}
        onCartClick={() => setIsCartOpen(true)}
        onMenuClick={() => setIsMobileMenuOpen(true)}
        onLoginClick={() => setIsLoginOpen(true)}
        searchQuery={searchQuery}                
        setSearchQuery={setSearchQuery} 
      />
      
      {/* Mobile Menu */}
      {isMobileMenuOpen && (
        <div className="fixed inset-0 z-40 md:hidden">
          <div className="absolute inset-0 bg-black bg-opacity-50" onClick={() => setIsMobileMenuOpen(false)}></div>
          <div className="absolute left-0 top-0 h-full w-64 bg-white shadow-xl">
            <div className="p-4">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-lg font-semibold">Menu</h2>
                <button onClick={() => setIsMobileMenuOpen(false)}>
                  <X className="h-6 w-6" />
                </button>
              </div>
              
              <div className="space-y-4">
                {!user && (
                  <button 
                    onClick={() => {
                      setIsLoginOpen(true);
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-2 px-3 rounded hover:bg-gray-100"
                  >
                    Login
                  </button>
                )}
                
                {isAdmin && (
                  <button 
                    onClick={() => {
                      setCurrentView('admin');
                      setIsMobileMenuOpen(false);
                    }}
                    className="w-full text-left py-2 px-3 rounded hover:bg-gray-100"
                  >
                    Admin Dashboard
                  </button>
                )}
                
                <button 
                  onClick={() => {
                    setCurrentView('shop');
                    setIsMobileMenuOpen(false);
                  }}
                  className="w-full text-left py-2 px-3 rounded hover:bg-gray-100"
                >
                  Shop
                </button>
                
                <div className="border-t pt-4">
                  <h3 className="font-medium mb-2">Categories</h3>
                  <div className="space-y-2">
                    <button 
                      onClick={() => {
                        setSelectedCategory('all');
                        setIsMobileMenuOpen(false);
                      }}
                      className="w-full text-left py-1 px-2 text-sm rounded hover:bg-gray-100"
                    >
                      All Products
                    </button>
                    {categories.map(category => (
                      <button 
                        key={category.id}
                        onClick={() => {
                          setSelectedCategory(category.slug);
                          setIsMobileMenuOpen(false);
                        }}
                        className="w-full text-left py-1 px-2 text-sm rounded hover:bg-gray-100"
                      >
                        {category.name} ({category.count})
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      
      <div className="container mx-auto px-4 py-8">
        <div className="flex flex-col lg:flex-row gap-8">
          {/* Sidebar */}
          <div className="lg:w-64 lg:flex-shrink-0">
            <div className="bg-white rounded-lg shadow-sm p-6 sticky top-24">
              <h2 className="font-semibold text-lg mb-4">Categories</h2>
              <div className="space-y-2">
                <button 
                  onClick={() => setSelectedCategory('all')}
                  className={`w-full text-left py-2 px-3 rounded transition-colors ${
                    selectedCategory === 'all' ? 'bg-purple-100 text-purple-700' : 'hover:bg-gray-100'
                  }`}
                >
                  All Products
                </button>
                {categories.map(category => (
                  <button 
                    key={category.id}
                    onClick={() => setSelectedCategory(category.slug)}
                    className={`w-full text-left py-2 px-3 rounded transition-colors flex justify-between ${
                      selectedCategory === category.slug ? 'bg-purple-100 text-purple-700' : 'hover:bg-gray-100'
                    }`}
                  >
                    <span>{category.name}</span>
                    <span className="text-sm text-gray-500">({category.count})</span>
                  </button>
                ))}
              </div>
              
              {isAdmin && (
                <div className="mt-6 pt-6 border-t">
                  <button
                    onClick={() => setCurrentView('admin')}
                    className="w-full bg-purple-600 text-white py-2 px-4 rounded hover:bg-purple-700 transition-colors"
                  >
                    Admin Dashboard
                  </button>
                </div>
              )}
            </div>
          </div>
          
          {/* Main Content */}
          <div className="flex-1">
            <div className="flex items-center justify-between mb-6">
              <h1 className="text-2xl font-bold">
                {selectedCategory === 'all' ? 'All Products' : 
                 categories.find(c => c.slug === selectedCategory)?.name || 'Products'} 
                ({visibleProducts.length})
              </h1>
              
              <div className="flex items-center space-x-4">
                <div className="hidden md:flex items-center space-x-2">
                  <Filter className="h-4 w-4 text-gray-500" />
                  <select 
                    value={sortOption}
                    onChange={(e) => setSortOption(e.target.value)}
                    className="border border-gray-300 rounded px-3 py-2 text-sm"
                  >
                    <option value="">Sort by</option>
                    <option value="price-asc">Price: Low to High</option>
                    <option value="price-desc">Price: High to Low</option>
                    <option value="newest">Newest First</option>
                    <option value="best-rated">Best Rated</option>
                  </select>
                </div>
              </div>
            </div>
            
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
              {visibleProducts.map(product => (
                <ProductCard 
                  key={product.id} 
                  product={product} 
                  productVariants={variants.filter(v => v.product_id === product.id)}
                  onAddToCart={handleAddToCart}
                  onQuickView={setQuickViewProduct}
                />
              ))}
            </div>
          </div>
        </div>
      </div>
      
      {/* Cart Sidebar */}
      <CartSidebar 
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cart={cart}
        updateQuantity={updateQuantity}
        removeFromCart={removeFromCart}
        getCartTotal={getCartTotal}
        onCheckout={() => {
          if (!user) {
            setIsLoginOpen(true);
            setIsCartOpen(false);
          } else {
            setIsCheckoutOpen(true);
            setIsCartOpen(false);
          }
        }}
      />
      
      {/* Login Modal */}
      <LoginModal 
        isOpen={isLoginOpen}
        onClose={() => setIsLoginOpen(false)}
        onLogin={login}
      />
      
      {/* Checkout Form */}
      {isCheckoutOpen && (
        <CheckoutForm 
          cart={cart}
          total={getCartTotal()}
          onSubmit={handleCheckout}
          onCancel={() => setIsCheckoutOpen(false)}
        />
      )}
      {/* Toasts */}
      <div className="fixed bottom-4 right-4 flex flex-col gap-2 z-50">
        {toasts.map(t => (
          <div key={t.id} className={`px-4 py-3 rounded shadow text-sm text-white transition-opacity
            ${t.type === 'success' ? 'bg-green-600' : ''}
            ${t.type === 'error' ? 'bg-red-600' : ''}
            ${t.type === 'info' ? 'bg-blue-600' : ''}
            ${t.type === 'warning' ? 'bg-yellow-500 text-black' : ''}`}>{t.message}</div>
        ))}
      </div>
    </div>
  );
};
export default App;

// -------------------- Added Variant Fetch & Derived Product Metrics --------------------
// Fetch variants & subscribe + derive product summaries
// Placed at file end to keep main component readable.

// NOTE: Because of Next.js 'use client', side-effects inside component.
// Add effect inside component definition (patch earlier)