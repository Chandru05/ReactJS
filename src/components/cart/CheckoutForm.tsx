'use client';
import React, { useState } from 'react';
import { X } from 'lucide-react';

interface CartItem {
    id: number;
    name:String;
    price: number;
    quantity: number;
    size: string;
    color: string;
}

interface CheckoutFormProps {
  cart: CartItem[];
  total: number;
  onSubmit: (formData: any) => void; // will receive { ...fields, mode, password? }
  onCancel: () => void;
}

const CheckoutForm: React.FC<CheckoutFormProps> = ({ cart, total, onSubmit, onCancel }) => {
  const [mode, setMode] = useState<'guest' | 'register'>('guest');
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    pincode: '',
    notes: '',
    password: '',
    confirmPassword: ''
  });
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (mode === 'register') {
      if (!formData.password || formData.password.length < 6) {
        alert('Password must be at least 6 characters');
        return;
      }
      if (formData.password !== formData.confirmPassword) {
        alert('Passwords do not match');
        return;
      }
    }
    onSubmit({ ...formData, mode });
  };
  
  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    setFormData(prev => ({
      ...prev,
      [e.target.name]: e.target.value
    }));
  };
  
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black bg-opacity-50" onClick={onCancel}></div>
      <div className="bg-white rounded-lg shadow-xl w-full max-w-2xl relative max-h-[90vh] overflow-y-auto">
        <div className="p-6">
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-xl font-semibold">Checkout</h2>
            <button onClick={onCancel}>
              <X className="h-6 w-6" />
            </button>
          </div>
          
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold mb-4">Order Summary</h3>
              <div className="space-y-3 mb-4">
                {cart.map((item, index) => {
                  // Guard: if price missing but has original_price & discount style fields
                  const derived = (item as any).original_price && (item as any).discount >= 0
                    ? (item as any).original_price - ((item as any).original_price * ((item as any).discount || 0) / 100)
                    : 0;
                  const unitRaw = Number(item.price);
                  const unit = Number.isFinite(unitRaw) ? unitRaw : Number(derived) || 0;
                  const line = unit * (Number(item.quantity) || 0);
                  return (
                    <div key={`${item.id}-${item.size}-${item.color}-${index}`} className="text-sm">
                      <div className="flex justify-between">
                        <span>{item.name} ({item.size}, {item.color})</span>
                        <span className="text-gray-600">₹{unit.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between text-xs mt-0.5">
                        <span>Qty: {item.quantity}</span>
                        <span className="font-medium">Line: ₹{line.toFixed(2)}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="border-t pt-3 space-y-1 text-sm">
                <div className="flex justify-between font-semibold text-base">
                  <span>Total:</span>
                  <span>₹{Number(total || 0).toFixed(2)}</span>
                </div>
              </div>
            </div>
            
            <div>
              <h3 className="font-semibold mb-4">Shipping Information</h3>
              <div className="flex items-center gap-4 mb-2">
                <label className="flex items-center gap-1 text-sm">
                  <input
                    type="radio"
                    name="checkout_mode"
                    value="guest"
                    checked={mode === 'guest'}
                    onChange={() => setMode('guest')}
                  />
                  Guest Checkout
                </label>
                <label className="flex items-center gap-1 text-sm">
                  <input
                    type="radio"
                    name="checkout_mode"
                    value="register"
                    checked={mode === 'register'}
                    onChange={() => setMode('register')}
                  />
                  Register & Save Account
                </label>
              </div>
              <p className="text-xs text-gray-500 mb-4">Choose "Register" to create an account while placing this order. Otherwise continue as guest.</p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium mb-1">Full Name *</label>
                  <input
                    type="text"
                    name="name"
                    value={formData.name}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Email *</label>
                  <input
                    type="email"
                    name="email"
                    value={formData.email}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Phone *</label>
                  <input
                    type="tel"
                    name="phone"
                    value={formData.phone}
                    onChange={handleChange}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    required
                  />
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Address *</label>
                  <textarea
                    name="address"
                    value={formData.address}
                    onChange={handleChange}
                    rows={3}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    required
                  ></textarea>
                </div>
                
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium mb-1">City *</label>
                    <input
                      type="text"
                      name="city"
                      value={formData.city}
                      onChange={handleChange}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      required
                    />
                  </div>
                  
                  <div>
                    <label className="block text-sm font-medium mb-1">Pincode *</label>
                    <input
                      type="text"
                      name="pincode"
                      value={formData.pincode}
                      onChange={handleChange}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                      required
                    />
                  </div>
                </div>
                
                <div>
                  <label className="block text-sm font-medium mb-1">Order Notes (Optional)</label>
                  <textarea
                    name="notes"
                    value={formData.notes}
                    onChange={handleChange}
                    rows={2}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                    placeholder="Any special instructions..."
                  ></textarea>
                </div>
                
                {mode === 'register' && (
                  <>
                    <div>
                      <label className="block text-sm font-medium mb-1">Password *</label>
                      <input
                        type="password"
                        name="password"
                        value={formData.password}
                        onChange={handleChange}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        required={mode === 'register'}
                      />
                    </div>
                    <div>
                      <label className="block text-sm font-medium mb-1">Confirm Password *</label>
                      <input
                        type="password"
                        name="confirmPassword"
                        value={formData.confirmPassword}
                        onChange={handleChange}
                        className="w-full border border-gray-300 rounded-lg px-3 py-2 focus:ring-2 focus:ring-purple-500 focus:border-transparent"
                        required={mode === 'register'}
                      />
                    </div>
                  </>
                )}

                <div className="bg-yellow-50 border border-yellow-200 rounded-lg p-4">
                  <p className="text-sm text-yellow-800">
                    <strong>Payment Method:</strong> Cash on Delivery (COD)<br/>
                    You will pay when the order is delivered to your address.
                  </p>
                </div>
                
                <div className="flex space-x-3">
                  <button
                    type="submit"
                    className="flex-1 bg-purple-600 text-white py-3 rounded-lg hover:bg-purple-700 transition-colors"
                  >
                    Place Order
                  </button>
                  <button
                    type="button"
                    onClick={onCancel}
                    className="px-6 py-3 border border-gray-300 rounded-lg hover:bg-gray-50 transition-colors"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default CheckoutForm;