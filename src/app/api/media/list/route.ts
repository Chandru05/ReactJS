import { NextRequest } from 'next/server';
import { getSupabaseAdmin } from '@/server/lib/supabaseAdmin';

// Lists objects under a given public folder URL. Expects query param ?folder=<full_public_url>
// Security: read-only; no auth required (public bucket). If bucket private, add auth token gating later.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const folderUrl = searchParams.get('folder');
  if (!folderUrl) {
    return new Response(JSON.stringify({ error: 'folder query param required' }), { status: 400 });
  }
  try {
    // Derive bucket and path from public URL
    // Public URL format: https://<ref>.supabase.co/storage/v1/object/public/<bucket>/<path>
  const match = folderUrl.match(/https:\/\/[^/]+\/storage\/v1\/object\/public\/([^/]+)\/(.*)/);
    if (!match) {
      return new Response(JSON.stringify({ error: 'invalid folder url format' }), { status: 422 });
    }
    const bucket = match[1];
  let path = decodeURIComponent(match[2]);
  path = path.replace(/\/$/, ''); // remove trailing slash

    const supabase = getSupabaseAdmin();
    // Improved recursive listing that distinguishes folders vs files by extension heuristic.
    async function listRecursive(bucket: string, prefix: string): Promise<string[]> {
      const { data, error } = await supabase.storage.from(bucket).list(prefix, { limit: 100 });
      if (error) {
        console.warn('[media.list] list error', error, 'prefix=', prefix);
        return [];
      }
      const results: string[] = [];
      for (const obj of data || []) {
        const name = obj.name;
        // If looks like an image file, push its public URL
        if (/\.(png|jpe?g|webp|gif|avif)$/i.test(name)) {
          const fullPath = (prefix ? `${prefix}/${name}` : name).replace(/\/+/g, '/');
          const { data: pub } = supabase.storage.from(bucket).getPublicUrl(fullPath);
          if (pub?.publicUrl) results.push(pub.publicUrl);
        } else {
          // treat as potential subfolder; recurse
          const subPrefix = prefix ? `${prefix}/${name}` : name;
          const nested = await listRecursive(bucket, subPrefix);
          results.push(...nested);
        }
      }
      return results;
    }
    const files = await listRecursive(bucket, path);
    return new Response(JSON.stringify({ files }), { status: 200 });
  } catch (e: any) {
    console.error('[media.list] unexpected', e);
    return new Response(JSON.stringify({ error: 'unexpected error' }), { status: 500 });
  }
}
