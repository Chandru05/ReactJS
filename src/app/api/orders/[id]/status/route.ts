import { NextRequest, NextResponse } from 'next/server';
import { orderService } from '@/server/services/orderService';
import { statusChangeSchema } from '@/server/schemas/orderSchemas';

interface Params { params: { id: string } }

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    const { id } = params;
    const json = await req.json();
    const { status } = statusChangeSchema.parse(json);
    const updated = await orderService.changeStatus(id, status);
    return NextResponse.json(updated, { status: 200 });
  } catch (e:any) {
    console.error('PATCH /api/orders/:id/status error', e);
    const statusCode = e?.name === 'ZodError' ? 422 : 400;
    return NextResponse.json({ error: e.message, issues: e.issues || undefined }, { status: statusCode });
  }
}
