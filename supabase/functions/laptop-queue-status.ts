// نبضة طابور الفني: الصفحة بتقول للسيرفر كام فحص معلّق على جهازها
const BRIDGE_KEY = Deno.env.get('LC_BRIDGE_KEY') ?? ''
const SB = Deno.env.get('SUPABASE_URL') ?? ''
const SRV = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
const ALLOWED_ORIGINS = ['https://laptop-check-eta.vercel.app', 'https://laptop-check-preview.vercel.app']

function corsFor(req: Request): Record<string, string> {
  const o = req.headers.get('origin') ?? ''
  const allow = ALLOWED_ORIGINS.includes(o) ? o : ALLOWED_ORIGINS[0]
  return {
    'Access-Control-Allow-Origin': allow,
    'Vary': 'Origin',
    'Access-Control-Allow-Headers': 'content-type, x-lc-key, authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  }
}
const reply = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsFor(req), 'content-type': 'application/json' } })

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsFor(req) })
  if (req.method !== 'POST') return reply(req, { error: 'method_not_allowed' }, 405)
  const origin = req.headers.get('origin')
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(req, { error: 'origin_not_allowed' }, 403)
  if (!BRIDGE_KEY || req.headers.get('x-lc-key') !== BRIDGE_KEY) return reply(req, { error: 'unauthorized' }, 401)

  const auth = req.headers.get('authorization') ?? ''
  if (!auth.toLowerCase().startsWith('bearer ')) return reply(req, { error: 'no_session' }, 401)
  const H = { apikey: SRV, Authorization: 'Bearer ' + SRV, 'Content-Type': 'application/json' }
  try {
    const ur = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: SRV, Authorization: auth } })
    if (!ur.ok) return reply(req, { error: 'bad_session' }, 401)
    const u = await ur.json().catch(() => null)
    if (!u?.id) return reply(req, { error: 'bad_session' }, 401)

    const pr = await (await fetch(`${SB}/rest/v1/profiles?id=eq.${u.id}&select=full_name,role,status`, { headers: H })).json().catch(() => null)
    const row = Array.isArray(pr) ? pr[0] : null
    if (!row || row.status !== 'active') return reply(req, { error: 'inactive_account' }, 403)

    let b: any = {}
    try { b = await req.json() } catch { b = {} }
    let n = Number(b.queued)
    if (!Number.isFinite(n) || n < 0) n = 0
    n = Math.min(Math.floor(n), 999)

    const r = await fetch(`${SB}/rest/v1/technician_device_queue?on_conflict=technician_id`, {
      method: 'POST',
      headers: { ...H, Prefer: 'resolution=merge-duplicates,return=minimal' },
      body: JSON.stringify([{ technician_id: u.id, technician_name: row.full_name ?? '', queued: n, last_seen: new Date().toISOString(), updated_at: new Date().toISOString() }]),
    })
    if (!r.ok) return reply(req, { error: 'write_failed', detail: (await r.text()).slice(0, 200) }, 500)
    return reply(req, { ok: true, queued: n })
  } catch (e) {
    return reply(req, { error: 'server_error', detail: String(e).slice(0, 200) }, 500)
  }
})
