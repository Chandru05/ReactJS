import { NextRequest, NextResponse } from 'next/server';
import { productService } from '@/server/services/productService';
import { getSupabasePublic } from '@/server/lib/supabasePublic';
import { updateProductSchema } from '@/server/schemas/productSchemas';

interface Params { params: { id: string } }

export async function PATCH(req: NextRequest, { params }: Params) {
  try {
    let isAdmin = false;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      isAdmin = true;
    } else {
      const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
      if (authHeader?.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.split(/\s+/)[1];
        try {
          const supabase = getSupabasePublic();
          const { data: userResp, error } = await supabase.auth.getUser(token);
          if (!error && userResp?.user?.user_metadata?.role === 'admin') isAdmin = true;
        } catch {}
      }
    }
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden: admin auth required' }, { status: 403 });
    const json = await req.json();
    const dto = updateProductSchema.parse({ ...json, id: params.id });
    const updated = await productService.update(dto);
    return NextResponse.json(updated);
  } catch (e:any) {
    const status = e?.name === 'ZodError' ? 422 : 400;
    return NextResponse.json({ error: e.message, issues: e.issues || undefined }, { status });
  }
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  try {
    let isAdmin = false;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      isAdmin = true;
    } else {
      const authHeader = _req.headers.get('authorization') || _req.headers.get('Authorization');
      if (authHeader?.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.split(/\s+/)[1];
        try {
          const supabase = getSupabasePublic();
          const { data: userResp, error } = await supabase.auth.getUser(token);
          if (!error && userResp?.user?.user_metadata?.role === 'admin') isAdmin = true;
        } catch {}
      }
    }
    if (!isAdmin) return NextResponse.json({ error: 'Forbidden: admin auth required' }, { status: 403 });
    await productService.delete(params.id);
    return NextResponse.json({ success: true });
  } catch (e:any) {
    return NextResponse.json({ error: e.message }, { status: 400 });
  }
}