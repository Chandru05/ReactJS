'use client';

import { useState, useEffect } from 'react';
import { Edit, Trash2, Plus, X } from 'lucide-react';
import { Product, OrderRecord, CustomerProfile, ProductVariant, OrderStatus } from '@/components/types';
import ProductForm from '@/components/products/ProductForm';
import { supabase } from '@/lib/supabase';

interface AdminDashboardProps {
  orders: OrderRecord[];
  products: (Product & { minPrice?: number; totalStock?: number })[];
  customers: CustomerProfile[];
  allVariants: ProductVariant[];
  onAddProduct: (product: Product, variants: ProductVariant[]) => Promise<void> | void;
  onUpdateProduct: (product: Product, variants: ProductVariant[]) => Promise<void> | void;
  onDeleteProduct: (id: string) => Promise<void> | void;
  onUpdateOrderStatus?: (orderId: string, status: OrderStatus) => void | Promise<void>;
}
export default function AdminDashboard({
  orders,
  products,
  customers,
  allVariants,
  onAddProduct,
  onUpdateProduct,
  onDeleteProduct,
  onUpdateOrderStatus,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState<'overview' | 'orders' | 'products' | 'customers'>('overview');
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [orderSearch, setOrderSearch] = useState('');
  const [customerPurchaseSearch, setCustomerPurchaseSearch] = useState('');
  const [loadingOrderItems, setLoadingOrderItems] = useState(false);

  const selectedOrder = selectedOrderId ? orders.find(o => o.id === selectedOrderId) : null;
  useEffect(() => {
    const loadItems = async () => {
      if (selectedOrder && (!selectedOrder.items || selectedOrder.items.length === 0)) {
        setLoadingOrderItems(true);
        const { data, error } = await supabase
          .from('orders')
          .select('*, order_items(*)')
          .eq('id', selectedOrder.id)
          .single();
        if (!error && data) {
          // Mutate local orders reference via callback passed? We'll just no-op if not provided.
          // Since parent holds orders state, we cannot set here directly; advise parent to supply a refresh callback in future.
          // Temporary: attach items to selectedOrder object (non-reactive) so modal shows.
          (selectedOrder as any).items = (data as any).order_items || [];
        }
        setLoadingOrderItems(false);
      }
    };
    loadItems();
  }, [selectedOrder]);

  const filteredOrders = orders.filter(o => {
    if (!orderSearch.trim()) return true;
    const q = orderSearch.toLowerCase();
    const customer = o.customer_id ? customers.find(c => c.id === o.customer_id) : null;
    const fields = [o.id, o.guest_name, o.guest_email, customer?.name, customer?.email].filter(Boolean).join(' ').toLowerCase();
    return fields.includes(q);
  });

  const selectedOrderCustomer = selectedOrder?.customer_id
    ? customers.find(c => c.id === selectedOrder.customer_id)
    : null;
  const selectedCustomer = selectedCustomerId ? customers.find(c => c.id === selectedCustomerId) : null;
  const selectedCustomerOrders = selectedCustomer ? orders.filter(o => o.customer_id === selectedCustomer.id) : [];

  const formatDateTime = (iso?: string) => {
    if (!iso) return '-';
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  };

  const computeAddressSnippet = (order: OrderRecord): string => {
    if (order.guest_address) return order.guest_address.length > 40 ? order.guest_address.slice(0, 40) + '…' : order.guest_address;
    if (order.customer_id) {
      const c = customers.find(cu => cu.id === order.customer_id);
      if (c) {
        const base = [c.address, c.city, c.pincode].filter(Boolean).join(', ');
        return base.length > 40 ? base.slice(0, 40) + '…' : (base || '-');
      }
    }
    return '-';
  };

  const getOrderContactPhone = (order: OrderRecord): string => {
    if (order.guest_phone) return order.guest_phone;
    if (order.customer_id) {
      const c = customers.find(cu => cu.id === order.customer_id);
      return c?.phone || '-';
    }
    return '-';
  };

  const getOrderEmail = (order: OrderRecord): string => {
    if (order.guest_email) return order.guest_email;
    if (order.customer_id) {
      const c = customers.find(cu => cu.id === order.customer_id);
      return c?.email || '-';
    }
    return '-';
  };

  const openForEdit = (product: Product | null) => {
    setEditingProduct(product);
    setIsFormOpen(true);
  };

  const closeForm = () => {
    setEditingProduct(null);
    setIsFormOpen(false);
  };

  return (
    <div className="p-6">
      {/* Tabs */}
      <div className="flex gap-4 mb-6">
        {(['overview', 'orders', 'products', 'customers'] as const).map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 rounded-lg ${
              activeTab === tab ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-600'
            }`}
          >
            {tab.charAt(0).toUpperCase() + tab.slice(1)}
          </button>
        ))}
      </div>

      {/* Overview */}
      {activeTab === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="bg-white p-6 rounded-lg shadow border">
            <h3 className="text-sm font-medium text-gray-500">Total Products</h3>
            <p className="mt-2 text-3xl font-semibold">{products.length}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border">
            <h3 className="text-sm font-medium text-gray-500">Total Orders</h3>
            <p className="mt-2 text-3xl font-semibold">{orders.length}</p>
          </div>
          <div className="bg-white p-6 rounded-lg shadow border">
            <h3 className="text-sm font-medium text-gray-500">Total Customers</h3>
            <p className="mt-2 text-3xl font-semibold">{customers.length}</p>
          </div>
        </div>
      )}

      {/* Orders */}
      {activeTab === 'orders' && (
        <div className="bg-white rounded-lg shadow border p-6">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3 mb-4">
            <h2 className="text-lg font-semibold">Orders</h2>
            <input
              type="text"
              value={orderSearch}
              onChange={e => setOrderSearch(e.target.value)}
              placeholder="Search by id, name, email..."
              className="border rounded px-3 py-2 text-sm w-full md:w-72"
            />
          </div>
          {orders.length === 0 ? (
            <p className="text-gray-500">No orders yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-3 text-left">ID</th>
                  <th className="px-4 py-3 text-left">Name / Email</th>
                  <th className="px-4 py-3 text-left">Phone</th>
                  <th className="px-4 py-3 text-left">Address</th>
                  <th className="px-4 py-3 text-left">Items</th>
                  <th className="px-4 py-3 text-left">Status</th>
                  <th className="px-4 py-3 text-left">Total</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredOrders.map(o => {
                  const rowCustomer = o.customer_id ? customers.find(c => c.id === o.customer_id) : null;
                  const displayName = o.guest_name || rowCustomer?.name || o.guest_email || rowCustomer?.email || 'Customer';
                  const itemCount = o.items ? o.items.reduce((sum, it) => sum + it.quantity, 0) : '-';
                  return (
                    <tr key={o.id} className="border-b last:border-0">
                      <td className="px-4 py-3 align-top max-w-[120px] truncate text-[11px] text-gray-500">{o.id}</td>
                      <td className="px-4 py-3 align-top">{displayName}<div className="text-xs text-gray-500">{getOrderEmail(o)}</div></td>
                      <td className="px-4 py-3 align-top">{getOrderContactPhone(o)}</td>
                      <td className="px-4 py-3 align-top max-w-[160px] truncate" title={computeAddressSnippet(o)}>{computeAddressSnippet(o)}</td>
                      <td className="px-4 py-3 align-top">{itemCount}</td>
                      <td className="px-4 py-3 align-top">
                        {onUpdateOrderStatus ? (
                          <select
                            className={`border rounded px-2 py-1 text-xs ${o.status === 'cancelled' ? 'bg-gray-100 text-gray-500 cursor-not-allowed opacity-70' : ''}`}
                            value={o.status}
                            disabled={o.status === 'cancelled'}
                            onChange={(e) => {
                              if (o.status === 'cancelled') return; // hard guard
                              const newStatus = e.target.value as OrderStatus;
                              if (newStatus === o.status) return;
                              const confirmMsg = `Change status from ${o.status} to ${newStatus}?`;
                              if (window.confirm(confirmMsg)) {
                                onUpdateOrderStatus(o.id, newStatus);
                              } else {
                                e.target.value = o.status;
                              }
                            }}
                            title={o.status === 'cancelled' ? 'Cancelled orders are read-only' : 'Update order status'}
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        ) : o.status}
                      </td>
                      <td className="px-4 py-3 align-top">₹{o.total}</td>
                      <td className="px-4 py-3 align-top">
                        <button
                          className="text-indigo-600 hover:underline text-xs"
                          onClick={() => setSelectedOrderId(o.id)}
                        >
                          Details
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Products */}
      {activeTab === 'products' && (
        <div className="bg-white rounded-lg shadow-sm border">
          <div className="p-6 border-b flex items-center justify-between">
            <h2 className="text-lg font-semibold">Product Management</h2>
            <button
              onClick={() => openForEdit(null)}
              className="bg-purple-600 text-white px-4 py-2 rounded-lg hover:bg-purple-700 flex items-center"
            >
              <Plus className="h-4 w-4 mr-2" />
              Add Product
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-gray-50">
                <tr>
                  <th className="px-6 py-3 text-left">Product</th>
                  <th className="px-6 py-3 text-left">Category</th>
                  <th className="px-6 py-3 text-left">Min Price</th>
                  <th className="px-6 py-3 text-left">Total Stock</th>
                  <th className="px-6 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {products.map(p => (
                  <tr key={p.id}>
                    <td className="px-6 py-4">{p.name}</td>
                    <td>{p.category}</td>
                    <td>₹{p.minPrice ?? '-'}</td>
                    <td>{p.totalStock ?? '-'}</td>
                    <td>
                      <button
                        onClick={() => openForEdit(p)}
                        className="text-indigo-600 hover:text-indigo-900 mr-2"
                      >
                        <Edit className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => p.id && onDeleteProduct(p.id)}
                        className="text-red-600 hover:text-red-900"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Customers */}
      {activeTab === 'customers' && (
        <div className="bg-white rounded-lg shadow border p-6">
          <h2 className="text-lg font-semibold mb-4">Customers</h2>
          {customers.length === 0 ? (
            <p className="text-gray-500">No customers yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50">
                  <th className="px-4 py-3 text-left">ID</th>
                  <th className="px-4 py-3 text-left">Name</th>
                  <th className="px-4 py-3 text-left">Email</th>
                  <th className="px-4 py-3 text-left">Phone</th>
                  <th className="px-4 py-3 text-left">Location</th>
                  <th className="px-4 py-3 text-left">Created</th>
                  <th className="px-4 py-3 text-left">Actions</th>
                </tr>
              </thead>
              <tbody>
                {customers.map(c => {
                  const loc = [c.city, c.pincode].filter(Boolean).join(' ');
                  return (
                    <tr key={c.id} className="border-b last:border-0">
                      <td className="px-4 py-3 text-[11px] text-gray-500 max-w-[140px] truncate" title={c.id}>{c.id}</td>
                      <td className="px-4 py-3">{c.name || '-'}</td>
                      <td className="px-4 py-3">{c.email}</td>
                      <td className="px-4 py-3">{c.phone || '-'}</td>
                      <td className="px-4 py-3">{loc || '-'}</td>
                      <td className="px-4 py-3">{formatDateTime(c.created_at)}</td>
                      <td className="px-4 py-3">
                        <button
                          className="text-indigo-600 hover:underline text-xs"
                          onClick={() => setSelectedCustomerId(c.id)}
                        >
                          Purchases
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Product Form Modal */}
      {isFormOpen && (
        <ProductForm
          product={editingProduct}
          variants={(allVariants ?? []).filter(v => v.product_id === editingProduct?.id)}
          onSave={async (product, variants) => {
            if (editingProduct) {
              await onUpdateProduct(product, variants);
            } else {
              await onAddProduct(product, variants);
            }
            closeForm();
          }}
          onCancel={closeForm}
        />
      )}

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelectedOrderId(null)} />
          <div className="relative bg-white w-full max-w-4xl rounded-lg shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="font-semibold text-lg">Order Details</h3>
              <button onClick={() => setSelectedOrderId(null)} className="text-gray-500 hover:text-gray-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-6 text-sm">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-2">
                  <h4 className="font-medium text-gray-700">Meta</h4>
                  <div><span className="text-gray-500">Order ID:</span> <span className="break-all text-[11px]">{selectedOrder.id}</span></div>
                  <div><span className="text-gray-500">Created:</span> {formatDateTime(selectedOrder.created_at)}</div>
                  <div className="flex items-center gap-2">
                    <span className="text-gray-500">Status:</span>
                    {onUpdateOrderStatus ? (
                      <select
                        className={`border rounded px-2 py-1 text-xs ${selectedOrder.status === 'cancelled' ? 'bg-gray-100 text-gray-500 cursor-not-allowed opacity-70' : ''}`}
                        value={selectedOrder.status}
                        disabled={selectedOrder.status === 'cancelled'}
                        onChange={(e) => {
                          if (selectedOrder.status === 'cancelled') return;
                          const newStatus = e.target.value as OrderStatus;
                          if (newStatus === selectedOrder.status) return;
                          const confirmMsg = `Change status from ${selectedOrder.status} to ${newStatus}?`;
                          if (window.confirm(confirmMsg)) {
                            onUpdateOrderStatus(selectedOrder.id, newStatus);
                          } else {
                            e.target.value = selectedOrder.status;
                          }
                        }}
                        title={selectedOrder.status === 'cancelled' ? 'Cancelled orders are read-only' : 'Update order status'}
                      >
                        <option value="pending">Pending</option>
                        <option value="confirmed">Confirmed</option>
                        <option value="shipped">Shipped</option>
                        <option value="delivered">Delivered</option>
                        <option value="cancelled">Cancelled</option>
                      </select>
                    ) : selectedOrder.status}
                  </div>
                </div>
                <div className="space-y-2">
                  <h4 className="font-medium text-gray-700">Customer</h4>
                  {selectedOrder.customer_id ? (
                    <>
                      <div><span className="text-gray-500">Type:</span> Registered</div>
                      <div><span className="text-gray-500">Name:</span> {selectedOrderCustomer?.name || '-'}</div>
                      <div><span className="text-gray-500">Email:</span> {selectedOrderCustomer?.email || '-'}</div>
                      <div><span className="text-gray-500">Phone:</span> {selectedOrderCustomer?.phone || '-'}</div>
                    </>
                  ) : (
                    <>
                      <div><span className="text-gray-500">Type:</span> Guest</div>
                      <div><span className="text-gray-500">Name:</span> {selectedOrder.guest_name || '-'}</div>
                      <div><span className="text-gray-500">Email:</span> {selectedOrder.guest_email || '-'}</div>
                      <div><span className="text-gray-500">Phone:</span> {selectedOrder.guest_phone || '-'}</div>
                    </>
                  )}
                </div>
                <div className="space-y-2">
                  <h4 className="font-medium text-gray-700">Shipping</h4>
                  {selectedOrder.guest_address ? (
                    <div className="whitespace-pre-line">{selectedOrder.guest_address}</div>
                  ) : selectedOrderCustomer ? (
                    <div className="whitespace-pre-line">{[selectedOrderCustomer.address, selectedOrderCustomer.city, selectedOrderCustomer.pincode].filter(Boolean).join(', ') || '-'}</div>
                  ) : '-'}
                  <div><span className="text-gray-500">Notes:</span> {selectedOrder.notes || '-'}</div>
                  <div><span className="text-gray-500">Total:</span> ₹{selectedOrder.total}</div>
                </div>
              </div>
              <div>
                <h4 className="font-medium text-gray-700 mb-2">Items</h4>
                {loadingOrderItems ? (
                  <p className="text-gray-500">Loading items...</p>
                ) : !selectedOrder.items || selectedOrder.items.length === 0 ? (
                  <p className="text-gray-500">No items.</p>
                ) : (
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="px-3 py-2 text-left">Product</th>
                        <th className="px-3 py-2 text-left">Variant</th>
                        <th className="px-3 py-2 text-left">Qty</th>
                        <th className="px-3 py-2 text-left">Unit</th>
                        <th className="px-3 py-2 text-left">Line</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedOrder.items.map(it => {
                        const line = (it.unit_price || 0) * (it.quantity || 0);
                        return (
                          <tr key={it.id || `${it.product_id}-${it.variant_id}`}> 
                            <td className="px-3 py-2">{it.product_name || it.product_id}</td>
                            <td className="px-3 py-2">{[it.size, it.color].filter(Boolean).join(' / ') || '-'}</td>
                            <td className="px-3 py-2">{it.quantity}</td>
                            <td className="px-3 py-2">₹{it.unit_price}</td>
                            <td className="px-3 py-2 font-medium">₹{line}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {selectedCustomer ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="absolute inset-0 bg-black/40" onClick={() => setSelectedCustomerId(null)} />
          <div className="relative bg-white w-full max-w-5xl rounded-lg shadow-lg max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b">
              <h3 className="font-semibold text-lg">Customer Purchases</h3>
              <button onClick={() => setSelectedCustomerId(null)} className="text-gray-500 hover:text-gray-700"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-6 text-sm">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="space-y-1">
                  <h4 className="font-medium text-gray-700">Profile</h4>
                  <div><span className="text-gray-500">Name:</span> {selectedCustomer?.name || '-'}</div>
                  <div><span className="text-gray-500">Email:</span> {selectedCustomer?.email}</div>
                  <div><span className="text-gray-500">Phone:</span> {selectedCustomer?.phone || '-'}</div>
                  <div><span className="text-gray-500">Created:</span> {formatDateTime(selectedCustomer?.created_at)}</div>
                </div>
                <div className="space-y-1 md:col-span-2">
                  <h4 className="font-medium text-gray-700">Orders ({selectedCustomerOrders.length})</h4>
                  {selectedCustomerOrders.length === 0 && <p className="text-gray-500">No orders.</p>}
                  {selectedCustomerOrders.map(o => (
                    <div key={o.id} className="border rounded-md mb-4">
                      <div className="flex flex-col md:flex-row md:items-center justify-between px-4 py-2 bg-gray-50 gap-2">
                        <div className="flex flex-col md:flex-row md:items-center gap-3 text-xs md:text-sm">
                          <span className="text-gray-500 break-all">ID: {o.id}</span>
                          <span>Status: {o.status}</span>
                          <span>Total: ₹{o.total}</span>
                          <span>Date: {formatDateTime(o.created_at)}</span>
                        </div>
                      </div>
                      <div className="p-3 overflow-x-auto">
                        {!o.items || o.items.length === 0 ? (
                          <p className="text-gray-500 text-xs">No items loaded.</p>
                        ) : (
                          <table className="w-full text-[11px]">
                            <thead>
                              <tr className="bg-gray-100">
                                <th className="px-2 py-1 text-left">Product</th>
                                <th className="px-2 py-1 text-left">Variant</th>
                                <th className="px-2 py-1 text-left">Qty</th>
                                <th className="px-2 py-1 text-left">Unit</th>
                                <th className="px-2 py-1 text-left">Line</th>
                              </tr>
                            </thead>
                            <tbody>
                              {o.items.map(it => {
                                const line = (it.unit_price || 0) * (it.quantity || 0);
                                return (
                                  <tr key={it.id || `${it.product_id}-${it.variant_id}`}> 
                                    <td className="px-2 py-1">{it.product_name || it.product_id}</td>
                                    <td className="px-2 py-1">{[it.size, it.color].filter(Boolean).join(' / ') || '-'}</td>
                                    <td className="px-2 py-1">{it.quantity}</td>
                                    <td className="px-2 py-1">₹{it.unit_price}</td>
                                    <td className="px-2 py-1 font-medium">₹{line}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
