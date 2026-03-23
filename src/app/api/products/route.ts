import { NextRequest, NextResponse } from 'next/server';
import { productService } from '@/server/services/productService';
import { getSupabasePublic } from '@/server/lib/supabasePublic';
import { createProductSchema } from '@/server/schemas/productSchemas';

export async function GET() {
  try {
    if (!process.env.NEXT_PUBLIC_SUPABASE_URL) {
      throw new Error('Missing NEXT_PUBLIC_SUPABASE_URL');
    }
    const products = await productService.list();
    const variants = await productService.listVariants();
    // Combine variants for convenience
    const map = new Map<string, any>();
    products.forEach(p => map.set(p.id, { ...p, variants: [] }));
    (variants||[]).forEach(v => {
      if (!v || !v.product_id) return;
      const entry = map.get(v.product_id);
      if (entry) {
        // Only push if product_id matches entry.id to avoid cross bleed
        if (v.product_id === entry.id) entry.variants.push(v);
      }
    });
    return NextResponse.json(Array.from(map.values()));
  } catch (e:any) {
    console.error('GET /api/products error', e);
    return NextResponse.json({ error: e.message, stack: process.env.NODE_ENV === 'development' ? e.stack : undefined }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    // Accept either service role key presence OR an authenticated admin user
    let isAdmin = false;
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      isAdmin = true; // server has capability; still could layer additional checks later
    } else {
      // Try to read auth header
      const authHeader = req.headers.get('authorization') || req.headers.get('Authorization');
      if (authHeader?.toLowerCase().startsWith('bearer ')) {
        const token = authHeader.split(/\s+/)[1];
        try {
          const supabase = getSupabasePublic();
          const { data: userResp, error } = await supabase.auth.getUser(token);
          if (!error && userResp?.user?.user_metadata?.role === 'admin') {
            isAdmin = true;
          }
        } catch (e) {
          // fall through; will reject below
        }
      }
    }
    if (!isAdmin) {
      return NextResponse.json({ error: 'Forbidden: admin auth required' }, { status: 403 });
    }
    const json = await req.json();
    const dto = createProductSchema.parse(json);
    const created = await productService.create(dto);
    return NextResponse.json(created, { status: 201 });
  } catch (e:any) {
    const status = e?.name === 'ZodError' ? 422 : 400;
    return NextResponse.json({ error: e.message, issues: e.issues || undefined }, { status });
  }
}