// firuzapasha.com — statistics relay (Cloudflare Worker)
// Lets the admin at firuzapasha.com/admin read GoatCounter statistics.
// Only the site owner can use it: every request must carry the owner's GitHub access key (the same one the admin signs in with).
// Settings (Worker → Settings → Variables): GC_CODE = firuzapasha, GH_USER = firuzapasha, GC_KEY = <GoatCounter API key, as a secret>
const ALLOWED_ORIGINS = ['https://firuzapasha.com', 'https://www.firuzapasha.com'];

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';
    const cors = {
      'Access-Control-Allow-Origin': ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Headers': 'Authorization',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const reply = (status, body) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (request.method !== 'GET') return reply(405, { error: 'method not allowed' });

    const url = new URL(request.url);
    if (!/^\/api\/v0\/stats\/[a-z]+$/.test(url.pathname)) return reply(404, { error: 'not found' });

    // Only the owner: check the GitHub key belongs to GH_USER
    const auth = request.headers.get('Authorization') || '';
    if (!auth.startsWith('Bearer ')) return reply(401, { error: 'sign in to the admin first' });
    const gh = await fetch('https://api.github.com/user', {
      headers: { Authorization: auth, 'User-Agent': 'firuzapasha-stats-relay', Accept: 'application/vnd.github+json' },
      cf: { cacheTtl: 0 }
    });
    if (!gh.ok) return reply(401, { error: 'access key not accepted' });
    const user = await gh.json();
    if (String(user.login || '').toLowerCase() !== String(env.GH_USER || '').toLowerCase()) return reply(403, { error: 'not allowed' });

    if (!env.GC_KEY || !env.GC_CODE) return reply(500, { error: 'relay not configured' });
    const r = await fetch(`https://${env.GC_CODE}.goatcounter.com${url.pathname}${url.search}`, {
      headers: { Authorization: 'Bearer ' + env.GC_KEY, 'Content-Type': 'application/json' }
    });
    return new Response(r.body, { status: r.status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
  }
};
