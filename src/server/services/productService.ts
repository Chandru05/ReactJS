import { getSupabaseAdmin } from '../lib/supabaseAdmin';
import { getSupabasePublic } from '../lib/supabasePublic';
import { CreateProductDTO, UpdateProductDTO } from '../schemas/productSchemas';

export const productService = {
  async list() {
    let client;
    try {
      client = getSupabaseAdmin();
    } catch {
      // Fallback to public client for read-only scenario
      client = getSupabasePublic();
    }
    const { data, error } = await client.from('products').select('*').order('created_at', { ascending: false });
    if (error) {
      console.error('[productService.list] error', error);
      throw new Error(error.message || 'Failed to list products');
    }
    return data || [];
  },
  async listVariants() {
    let client;
    try {
      client = getSupabaseAdmin();
    } catch {
      client = getSupabasePublic();
    }
    const { data, error } = await client.from('product_variants').select('*');
    if (error) {
      console.error('[productService.listVariants] error', error);
      throw new Error(error.message || 'Failed to list variants');
    }
    return data || [];
  },
  async create(input: CreateProductDTO) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Service role not configured');
    }
    const { variants, ...product } = input;
    // Never send id or price
  const supabaseAdmin = process.env.SUPABASE_SERVICE_ROLE_KEY ? getSupabaseAdmin() : getSupabasePublic();
  const { data: prodRow, error: prodErr } = await supabaseAdmin
      .from('products')
      .insert([{ ...product }])
      .select('*')
      .single();
    if (prodErr) throw prodErr;
    const variantsPayload = [] as any[];
    for (const v of variants) {
      const base: any = {
        product_id: prodRow.id,
        size: v.size,
        color: v.color,
        stock: v.stock,
        original_price: v.original_price,
        discount: v.discount,
        sku: v.sku ?? null,
        images: v.images ?? null,
        image_folder: v.image_folder ?? null,
      };
      if (v.id) base.id = v.id; // include only if defined
      // If image_folder provided and no images, attempt to list objects to populate images
      if (base.image_folder && (!base.images || base.images.length === 0)) {
        try {
          const match = base.image_folder.match(/https:\/\/[^/]+\/storage\/v1\/object\/public\/([^/]+)\/(.*)/);
          if (match) {
            const bucket = match[1];
            const path = decodeURIComponent(match[2]).replace(/\/$/, '');
            const { data: objs } = await supabaseAdmin.storage.from(bucket).list(path, { limit: 50 });
            base.images = (objs || []).filter(o => o.name && !o.name.endsWith('/')).map(o => `${base.image_folder.replace(/\/$/, '')}/${o.name}`);
          }
        } catch(e) { /* ignore populate errors */ }
      }
      variantsPayload.push(base);
    }
    if (variantsPayload.length) {
      const { error: varErr } = await supabaseAdmin.from('product_variants').insert(variantsPayload).select('*');
      if (varErr) throw varErr;
    }
    return { ...prodRow, variants: variantsPayload };
  },
  async update(input: UpdateProductDTO) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Service role not configured');
    }
    const { id, variants, ...fields } = input;
  const supabaseAdmin = process.env.SUPABASE_SERVICE_ROLE_KEY ? getSupabaseAdmin() : getSupabasePublic();
    // Update product core fields
    if (Object.keys(fields).length) {
      const { error: uErr } = await supabaseAdmin.from('products').update(fields).eq('id', id);
      if (uErr) throw uErr;
    }
    // Diff variants: fetch existing
  const { data: existingVariants, error: exErr } = await supabaseAdmin.from('product_variants').select('*').eq('product_id', id);
    if (exErr) throw exErr;
    const existingMap = new Map((existingVariants||[]).map(v => [`${v.size}|||${v.color}`, v]));
    const incomingKeys = new Set(variants.map(v => `${v.size}|||${v.color}`));
    const toDelete = (existingVariants||[]).filter(v => !incomingKeys.has(`${v.size}|||${v.color}`)).map(v => v.id).filter(Boolean);
    if (toDelete.length) {
      const { error: delErr } = await supabaseAdmin.from('product_variants').delete().in('id', toDelete as string[]);
      if (delErr) throw delErr;
    }
    // Upsert incoming (dedupe by size/color)
    const seen = new Set<string>();
    const upsertPayloadPromises = variants.filter(v => {
      const key = `${v.size}|||${v.color}`;
      if (seen.has(key)) return false; seen.add(key); return true;
    }).map(async v => {
      const existingId = existingMap.get(`${v.size}|||${v.color}`)?.id;
      const rec: any = {
        product_id: id,
        size: v.size,
        color: v.color,
        stock: v.stock,
        original_price: v.original_price,
        discount: v.discount,
        sku: v.sku ?? null,
        images: v.images ?? null,
        image_folder: v.image_folder ?? null,
      };
      // auto-populate if folder provided but no images
      if (rec.image_folder && (!rec.images || rec.images.length === 0)) {
        try {
          const match = rec.image_folder.match(/https:\/\/[^/]+\/storage\/v1\/object\/public\/([^/]+)\/(.*)/);
          if (match) {
            const bucket = match[1];
            const path = decodeURIComponent(match[2]).replace(/\/$/, '');
            const { data: objs } = await supabaseAdmin.storage.from(bucket).list(path, { limit: 100 });
            rec.images = (objs || []).filter(o => o.name && !o.name.endsWith('/')).map(o => {
              const fullPath = `${path}/${o.name}`.replace(/\/+/, '/');
              return supabaseAdmin.storage.from(bucket).getPublicUrl(fullPath).data.publicUrl;
            });
          }
        } catch(e) { /* ignore */ }
      }
      const finalId = existingId || v.id;
      if (finalId) rec.id = finalId; // only include if we truly have an id
      return rec;
    });
    const upsertPayload = await Promise.all(upsertPayloadPromises);
    if (upsertPayload.length) {
      const { error: upErr } = await supabaseAdmin.from('product_variants').upsert(upsertPayload);
      if (upErr) throw upErr;
    }
    const { data: finalProduct } = await supabaseAdmin.from('products').select('*').eq('id', id).single();
    const { data: finalVariants } = await supabaseAdmin.from('product_variants').select('*').eq('product_id', id);
    return { ...finalProduct, variants: finalVariants };
  },
  async delete(id: string) {
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY) {
      throw new Error('Service role not configured');
    }
    // delete variants first (FK cascade may handle, but explicit for clarity)
  const supabaseAdmin = process.env.SUPABASE_SERVICE_ROLE_KEY ? getSupabaseAdmin() : getSupabasePublic();
  await supabaseAdmin.from('product_variants').delete().eq('product_id', id);
  const { error } = await supabaseAdmin.from('products').delete().eq('id', id);
    if (error) throw error;
    return { id };
  }
};

export type ProductService = typeof productService;