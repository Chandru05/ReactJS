'use client';

import React, { useState, useEffect, useMemo } from 'react';

import Header from '@/components/layout/Header';

import { CheckoutFormData, Product, OrderRecord, OrderItem, CustomerProfile, ProductVariant } from '@/components/types';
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
// NOTE: Direct table writes for orders/status now routed through API endpoints.

// Mock data for development
const categories = [
  { id: 1, name: 'Dresses', slug: 'dresses', count: 45 },
  { id: 2, name: 'Tops', slug: 'tops', count: 32 },
  { id: 3, name: 'Bottoms', slug: 'bottoms', count: 28 },
  { id: 4, name: 'Ethnic Wear', slug: 'ethnic', count: 38 },
  { id: 5, name: 'Western Wear', slug: 'western', count: 42 }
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
  // Realtime-backed domain state
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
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
  // Fetch variants and subscribe only for admins
  useEffect(() => {
    if (!isAdmin) { setVariantsLoading(false); return; }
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
  }, [isAdmin]);

  // Load Orders & Customers only for admins + realtime
  useEffect(() => {
    if (!isAdmin) { setOrders([]); setCustomers([]); return; }
    const fetchOrders = async () => {
      const { data, error } = await supabase
        .from('orders')
        .select('*, order_items(*)')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('fetch orders err', error);
      } else if (data) {
        setOrders(data as unknown as OrderRecord[]);
      }
    };
    const fetchCustomers = async () => {
      const { data, error } = await supabase
        .from('customers')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) {
        console.error('fetch customers err', error);
      } else if (data) {
        setCustomers(data as CustomerProfile[]);
      }
    };
    fetchOrders();
    fetchCustomers();
    const channel = supabase
      .channel('rt-orders-customers')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (payload) => {
        const row = payload.new as any;
        setOrders(prev => {
          if (payload.eventType === 'DELETE') {
            return prev.filter(o => o.id !== (payload.old as any).id);
          }
          return prev.some(o => o.id === row.id)
            ? prev.map(o => (o.id === row.id ? { ...o, ...row } : o))
            : [row as OrderRecord, ...prev];
        });
        fetchOrders();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => fetchOrders())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'customers' }, (payload) => {
        const row = payload.new as any;
        setCustomers(prev => {
          if (payload.eventType === 'DELETE') {
            return prev.filter(c => c.id !== (payload.old as any).id);
          }
          return prev.some(c => c.id === row.id)
            ? prev.map(c => (c.id === row.id ? { ...c, ...row } : c))
            : [row as CustomerProfile, ...prev];
        });
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [isAdmin]);

  // Derived product metrics based on current variant list
  const enrichedProducts = useMemo(() => {
    return products.map(p => {
      const baseVariants: any[] = isAdmin ? variants.filter(v => v.product_id === p.id) : (p as any).variants || [];
      if (!baseVariants || baseVariants.length === 0) return p;
      let minPrice: number | undefined = undefined;
      let totalStock = 0;
      baseVariants.forEach(v => {
        const effPrice = v.price ?? (v.original_price - (v.original_price * (v.discount / 100)));
        if (effPrice !== undefined && (minPrice === undefined || effPrice < minPrice)) {
          minPrice = effPrice;
        }
        totalStock += v.stock ?? 0;
      });
      return { ...p, minPrice, totalStock } as Product & { minPrice?: number; totalStock?: number };
    });
  }, [products, variants, isAdmin]);
  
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
  
  const handleCheckout = async (orderData: any) => {
    try {
      const { mode, name, email, phone, address, city, pincode, notes, password } = orderData;
      // If registering, perform auth signup first client-side (still needed for session establishment)
      let customer_id: string | null = null;
      if (mode === 'register' && !user) {
        const { data: signUpData, error: signUpErr } = await supabase.auth.signUp({ email, password });
        if (signUpErr) { addToast('error', `Registration failed: ${signUpErr.message}`); return; }
        customer_id = signUpData.user?.id || null;
      } else if (user && mode !== 'guest') {
        customer_id = user.id;
      }

      const apiPayload: any = {
        mode: customer_id ? (mode === 'guest' ? 'guest' : (mode === 'register' ? 'register' : 'existing')) : 'guest',
        customer_id: customer_id || null,
        notes: notes || undefined,
        total: getCartTotal(),
        items: cart.map(ci => ({
          product_id: ci.id,
          variant_id: ci.variant_id || null,
          product_name: ci.name || (ci as any).product_name || 'Unknown',
          size: ci.size,
            color: ci.color,
          quantity: ci.quantity,
          unit_price: ci.price
        }))
      };
      if (!customer_id) {
        apiPayload.guest = { name, email, phone, address, city, pincode };
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(apiPayload)
      });
      if (!res.ok) {
        const err = await res.json().catch(()=>({ error: res.statusText }));
        addToast('error', `Order failed: ${err.error || res.statusText}`);
        return;
      }
      const order = await res.json();
      setOrders(prev => [order as OrderRecord, ...prev]);
      cart.forEach(item => removeFromCart(item.id, item.size, item.color));
      setIsCheckoutOpen(false);
      addToast('success','Order placed successfully');
    } catch (e:any) {
      console.error('checkout api err', e);
      addToast('error','Unexpected checkout error');
    }
  };

  const handleUpdateOrderStatus = async (orderId: string, status: string) => {
    const existing = orders.find(o => o.id === orderId);
    if (!existing) { addToast('error','Order not found'); return; }
    if (existing.status === 'cancelled') { addToast('warning','Cancelled order is read-only'); return; }
    if (existing.status === status) return;
    try {
      let token: string | undefined;
      try { token = (await supabase.auth.getSession()).data.session?.access_token; } catch {}
      const res = await fetch(`/api/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({ status })
      });
      if (!res.ok) {
        const err = await res.json().catch(()=>({ error: res.statusText }));
        addToast('error', `Status update failed: ${err.error || res.statusText}`);
        return;
      }
      const updated = await res.json();
      setOrders(prev => prev.map(o => o.id === orderId ? { ...(o as any), ...updated } : o));
      addToast('success','Order status updated');
    } catch (e:any) {
      console.error('status update api err', e);
      addToast('error','Unexpected status update error');
    }
  };

// Add Product via API
const handleAddProduct = async (product: Product, variants: ProductVariant[]) => {
  try {
    const payload = {
      name: product.name,
      category: product.category,
      image: product.image || null,
      featured: product.featured ?? false,
      rating: product.rating ?? 0,
      reviews: product.reviews ?? 0,
      source_place: (product as any).source_place || null,
      vendor: (product as any).vendor || null,
      variants: variants.map(v => ({
        id: v.id,
        size: v.size,
        color: v.color,
        stock: v.stock,
        original_price: v.original_price,
        discount: v.discount,
        sku: v.sku || null,
        images: v.images || null,
        image_folder: v.image_folder || null,
      }))
    };
  let token: string | undefined; try { token = (await supabase.auth.getSession()).data.session?.access_token; } catch {}
  const res = await fetch('/api/products', { method: 'POST', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(payload) });
    if (!res.ok) {
      const err = await res.json().catch(()=>({ error: res.statusText }));
      addToast('error', `Add product failed: ${err.error}`);
      return;
    }
    const created = await res.json();
    setProducts(prev => [created, ...prev]);
    if (created.variants) setVariants(prev => [...prev, ...created.variants]);
    addToast('success','Product created');
  } catch (e:any) {
    console.error('create product error', e);
    addToast('error','Unexpected product create error');
  }
};

// Update Product via API
const handleUpdateProduct = async (product: Product, incomingVariants: ProductVariant[]): Promise<void> => {
  try {
    const payload = {
      name: product.name,
      category: product.category,
      image: product.image || null,
      featured: product.featured ?? false,
      rating: product.rating ?? 0,
      reviews: product.reviews ?? 0,
      source_place: (product as any).source_place || null,
      vendor: (product as any).vendor || null,
      variants: incomingVariants.map(v => ({
        id: v.id,
        size: v.size,
        color: v.color,
        stock: v.stock,
        original_price: v.original_price,
        discount: v.discount,
        sku: v.sku || null,
        images: v.images || null,
        image_folder: v.image_folder || null,
      }))
    };
  let token: string | undefined; try { token = (await supabase.auth.getSession()).data.session?.access_token; } catch {}
  const res = await fetch(`/api/products/${product.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: JSON.stringify(payload) });
    if (!res.ok) {
      const err = await res.json().catch(()=>({ error: res.statusText }));
      addToast('error', `Update failed: ${err.error}`);
      return;
    }
    const updated = await res.json();
    setProducts(prev => prev.map(p => p.id === product.id ? { ...p, ...updated } : p));
    if (updated.variants) {
      // Replace variants for this product
      setVariants(prev => [
        ...prev.filter(v => v.product_id !== product.id),
        ...updated.variants
      ]);
    }
    addToast('success','Product updated');
  } catch (e:any) {
    console.error('update product error', e);
    addToast('error','Unexpected product update error');
  }
};

// Delete Product via API
const handleDeleteProduct = async (id: string) => {
  try {
  let token: string | undefined; try { token = (await supabase.auth.getSession()).data.session?.access_token; } catch {}
  const res = await fetch(`/api/products/${id}`, { method: 'DELETE', headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}) } });
    if (!res.ok) {
      const err = await res.json().catch(()=>({ error: res.statusText }));
      addToast('error', `Delete failed: ${err.error}`);
      return;
    }
    setProducts(prev => prev.filter(p => p.id !== id));
    setVariants(prev => prev.filter(v => v.product_id !== id));
    addToast('success','Product deleted');
  } catch (e:any) {
    console.error('delete product error', e);
    addToast('error','Unexpected product delete error');
  }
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
          allVariants={variants}
          onUpdateOrderStatus={handleUpdateOrderStatus}
        />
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
              {visibleProducts.map(product => {
                const cardVariants = isAdmin 
                  ? variants.filter(v => v.product_id === product.id) 
                  : (product.variants || []);
                return (
                  <ProductCard 
                    key={product.id} 
                    product={product}
                    productVariants={cardVariants}
                    onAddToCart={handleAddToCart}
                    onQuickView={setQuickViewProduct}
                  />
                );
              })}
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
          // Open checkout directly; inside CheckoutForm user can choose guest/register
          setIsCheckoutOpen(true);
          setIsCartOpen(false);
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