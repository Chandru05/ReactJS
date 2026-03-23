import { NextRequest, NextResponse } from 'next/server';
import { orderService, PlaceOrderInput } from '@/server/services/orderService';
import { placeOrderSchema } from '@/server/schemas/orderSchemas';

export async function POST(req: NextRequest) {
  try {
    const json = await req.json();
    const body = placeOrderSchema.parse(json) as PlaceOrderInput;
    const order = await orderService.placeOrder(body);
    return NextResponse.json(order, { status: 201 });
  } catch (e: any) {
    console.error('POST /api/orders error', e);
    const status = e?.name === 'ZodError' ? 422 : 400;
    return NextResponse.json({ error: e.message, issues: e.issues || undefined }, { status });
  }
}
