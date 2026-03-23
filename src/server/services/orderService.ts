import { getSupabaseAdmin } from '../lib/supabaseAdmin';
import { OrderStatus } from '@/components/types';

export interface PlaceOrderInput {
  mode: 'guest' | 'register' | 'existing';
  customer_id?: string | null;
  guest?: {
    name: string;
    email: string;
    phone: string;
    address: string;
    city: string;
    pincode: string;
  };
  items: Array<{
    product_id: string;
    variant_id?: string | null;
    product_name: string;
    size?: string;
    color?: string;
    quantity: number;
    unit_price: number;
  }>;
  notes?: string;
  total: number;
  currency?: string;
}

export const orderService = {
  async placeOrder(input: PlaceOrderInput) {
    const { items, total, notes, customer_id, guest, currency = 'INR' } = input;
    if (!items || items.length === 0) throw new Error('No items');
    // Insert order
    const orderPayload: any = {
      status: 'pending',
      total,
      notes: notes || null,
      currency,
      stock_applied: false,
    };
    if (customer_id) {
      orderPayload.customer_id = customer_id;
    } else if (guest) {
      orderPayload.guest_name = guest.name;
      orderPayload.guest_email = guest.email;
      orderPayload.guest_phone = guest.phone;
      orderPayload.guest_address = `${guest.address}, ${guest.city} ${guest.pincode}`;
    } else {
      throw new Error('Missing customer or guest info');
    }

  const supabaseAdmin = getSupabaseAdmin();
  const { data: orderRow, error: orderErr } = await supabaseAdmin
      .from('orders')
      .insert([orderPayload])
      .select('*')
      .single();
    if (orderErr) throw orderErr;

    const itemsPayload = items.map(it => ({
      order_id: orderRow.id,
      product_id: it.product_id,
      variant_id: it.variant_id || null,
      product_name: it.product_name,
      size: it.size,
      color: it.color,
      quantity: it.quantity,
      unit_price: it.unit_price,
    }));

    const { error: itemsErr } = await supabaseAdmin.from('order_items').insert(itemsPayload);
    if (itemsErr) throw itemsErr;

    // Return full order
  const { data: fullOrder, error: fullErr } = await supabaseAdmin
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderRow.id)
      .single();
    if (fullErr) throw fullErr;
    return fullOrder;
  },

  async changeStatus(orderId: string, newStatus: OrderStatus) {
  const APPLY_STATES = new Set(['confirmed','shipped','delivered']);
  const supabaseAdmin = getSupabaseAdmin();
  const { data: order, error } = await supabaseAdmin
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .single();
    if (error) throw error;
    if (!order) throw new Error('Order not found');
    if (order.status === 'cancelled') throw new Error('Cancelled order is read-only');
    if (order.status === newStatus) return order;

    // Update status first
    const { data: updated, error: updErr } = await supabaseAdmin
      .from('orders')
      .update({ status: newStatus })
      .eq('id', orderId)
      .select('*, order_items(*)')
      .single();
    if (updErr) throw updErr;

    const items = (updated as any).order_items || [];

    const adjustVariant = async (variantId: string, qty: number, dir: 'dec' | 'inc') => {
      const rpcName = dir === 'dec' ? 'decrement_variant_stock' : 'increment_variant_stock';
      const { error: rpcErr } = await supabaseAdmin.rpc(rpcName, { p_variant_id: variantId, p_qty: qty });
      if (rpcErr) {
        const { data: currentRow } = await supabaseAdmin
          .from('product_variants')
          .select('stock')
          .eq('id', variantId)
          .single();
        if (currentRow) {
          const newStock = Math.max(0, (currentRow.stock || 0) + (dir === 'dec' ? -qty : qty));
          await supabaseAdmin.from('product_variants').update({ stock: newStock }).eq('id', variantId);
        }
      }
    };

    // Apply logic based on previous state
    if (APPLY_STATES.has(newStatus) && !order.stock_applied) {
      for (const it of items) if (it.variant_id) await adjustVariant(it.variant_id, it.quantity, 'dec');
      await supabaseAdmin.from('orders').update({ stock_applied: true }).eq('id', orderId);
    } else if (newStatus === 'cancelled' && order.stock_applied) {
      for (const it of items) if (it.variant_id) await adjustVariant(it.variant_id, it.quantity, 'inc');
      await supabaseAdmin.from('orders').update({ stock_applied: false }).eq('id', orderId);
    }

    const { data: finalOrder, error: finalErr } = await supabaseAdmin
      .from('orders')
      .select('*, order_items(*)')
      .eq('id', orderId)
      .single();
    if (finalErr) throw finalErr;
    return finalOrder;
  }
};
