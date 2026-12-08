// إدارة الفنيين من شاشة المشرف: إضافة/تعديل اسم وتخصص/إيقاف وتشغيل
const SB = Deno.env.get('SUPABASE_URL') ?? ''
const SRV = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

const cors = (req: Request) => ({
  'Access-Control-Allow-Origin': req.headers.get('origin') ?? '*',
  'Vary': 'Origin',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
})
const reply = (req: Request, body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors(req), 'content-type': 'application/json' } })

const H: Record<string, string> = { apikey: SRV, Authorization: 'Bearer ' + SRV, 'Content-Type': 'application/json' }
const rest = (path: string, init: RequestInit = {}) => fetch(`${SB}/rest/v1/${path}`, { headers: H, ...init })
const clean = (v: unknown, max: number): string | null => {
  if (typeof v !== 'string') return null
  const t = v.trim().replace(/[\u0000-\u001f\u007f]/g, '')
  return t.length ? t.slice(0, max) : null
}

async function supervisor(req: Request): Promise<string | null> {
  const auth = req.headers.get('authorization') ?? ''
  if (!auth.toLowerCase().startsWith('bearer ')) return null
  const r = await fetch(`${SB}/auth/v1/user`, { headers: { apikey: SRV, Authorization: auth } })
  if (!r.ok) return null
  const u = await r.json().catch(() => null)
  if (!u?.id) return null
  const pr = await (await rest(`profiles?id=eq.${u.id}&select=role,status`)).json().catch(() => null)
  const row = Array.isArray(pr) ? pr[0] : null
  if (!row || row.role !== 'supervisor' || row.status !== 'active') return null
  return u.id as string
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) })
  if (req.method !== 'POST') return reply(req, { error: 'method_not_allowed' }, 405)
  if (!SRV) return reply(req, { error: 'server_not_configured' }, 500)

  const who = await supervisor(req)
  if (!who) return reply(req, { error: 'supervisor_only' }, 403)

  let b: any = {}
  try { b = await req.json() } catch { return reply(req, { error: 'bad_body' }, 400) }
  const action = String(b.action || '')

  try {
    if (action === 'list') {
      const r = await rest('profiles?select=id,full_name,name_ar,email,role,specialty,status&role=in.(technician,maintenance)&order=full_name')
      return reply(req, { ok: true, rows: await r.json() })
    }

    if (action === 'create') {
      const name = clean(b.full_name, 80)
      const spec = clean(b.specialty, 40)
      const pw = typeof b.password === 'string' ? b.password : ''
      const role = b.role === 'maintenance' ? 'maintenance' : 'technician'
      if (!name) return reply(req, { error: 'name_required' }, 400)
      if (!spec) return reply(req, { error: 'specialty_required' }, 400)
      if (pw.length < 8) return reply(req, { error: 'password_too_short' }, 400)
      let email = clean(b.email, 120)
      if (!email) email = `t-${crypto.randomUUID().slice(0, 8)}@yas.local`
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return reply(req, { error: 'bad_email' }, 400)

      const dup = await (await rest(`profiles?email=eq.${encodeURIComponent(email)}&select=id`)).json().catch(() => [])
      if (Array.isArray(dup) && dup.length) return reply(req, { error: 'email_exists' }, 409)

      const cr = await fetch(`${SB}/auth/v1/admin/users`, {
        method: 'POST', headers: H,
        body: JSON.stringify({ email, password: pw, email_confirm: true, user_metadata: { full_name: name } }),
      })
      const cu = await cr.json().catch(() => null)
      if (!cr.ok || !cu?.id) return reply(req, { error: 'auth_create_failed', detail: cu?.msg || cu?.message || '' }, 400)

      // الترجر بتاع auth بيعمل صف بروفايل تلقائي — فنعمل upsert بدل insert
      const pr = await rest('profiles?on_conflict=id', {
        method: 'POST',
        headers: { ...H, Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify([{ id: cu.id, full_name: name, name_ar: name, email, role, specialty: spec, status: 'active' }]),
      })
      if (!pr.ok) {
        await fetch(`${SB}/auth/v1/admin/users/${cu.id}`, { method: 'DELETE', headers: H })
        await rest(`profiles?id=eq.${cu.id}`, { method: 'DELETE' }).catch(() => null)
        return reply(req, { error: 'profile_create_failed', detail: (await pr.text()).slice(0, 300) }, 400)
      }
      return reply(req, { ok: true, id: cu.id, email })
    }

    if (action === 'update') {
      const id = clean(b.id, 40)
      if (!id) return reply(req, { error: 'id_required' }, 400)
      const patch: Record<string, unknown> = {}
      const name = clean(b.full_name, 80)
      const spec = clean(b.specialty, 40)
      if (name) { patch.full_name = name; patch.name_ar = name }
      if (spec) patch.specialty = spec
      if (!Object.keys(patch).length) return reply(req, { error: 'nothing_to_update' }, 400)
      const r = await rest(`profiles?id=eq.${id}`, {
        method: 'PATCH', headers: { ...H, Prefer: 'return=representation' }, body: JSON.stringify(patch),
      })
      const rows = await r.json().catch(() => null)
      if (!r.ok) return reply(req, { error: 'update_failed' }, 400)
      if (!Array.isArray(rows) || !rows.length) return reply(req, { error: 'not_found' }, 404)
      if (name) {
        await fetch(`${SB}/auth/v1/admin/users/${id}`, {
          method: 'PUT', headers: H, body: JSON.stringify({ user_metadata: { full_name: name } }),
        })
      }
      return reply(req, { ok: true, row: rows[0] })
    }

    if (action === 'disable' || action === 'enable') {
      const id = clean(b.id, 40)
      if (!id) return reply(req, { error: 'id_required' }, 400)
      if (id === who) return reply(req, { error: 'cannot_change_self' }, 400)
      const on = action === 'enable'
      const r = await rest(`profiles?id=eq.${id}`, {
        method: 'PATCH', headers: { ...H, Prefer: 'return=representation' },
        body: JSON.stringify({ status: on ? 'active' : 'inactive' }),
      })
      const rows = await r.json().catch(() => null)
      if (!r.ok) return reply(req, { error: 'update_failed' }, 400)
      if (!Array.isArray(rows) || !rows.length) return reply(req, { error: 'not_found' }, 404)
      await fetch(`${SB}/auth/v1/admin/users/${id}`, {
        method: 'PUT', headers: H, body: JSON.stringify({ ban_duration: on ? 'none' : '876000h' }),
      })
      return reply(req, { ok: true, status: on ? 'active' : 'inactive' })
    }

    if (action === 'set_password') {
      const id = clean(b.id, 40)
      const pw = typeof b.password === 'string' ? b.password : ''
      if (!id) return reply(req, { error: 'id_required' }, 400)
      if (pw.length < 8) return reply(req, { error: 'password_too_short' }, 400)
      if (pw.length > 72) return reply(req, { error: 'password_too_long' }, 400)
      const pr = await (await rest('profiles?id=eq.' + encodeURIComponent(id) + '&select=id,role')).json().catch(() => null)
      const row = Array.isArray(pr) ? pr[0] : null
      if (!row || ['technician', 'maintenance'].indexOf(row.role) < 0) return reply(req, { error: 'not_found' }, 404)
      const r = await fetch(SB + '/auth/v1/admin/users/' + encodeURIComponent(id), {
        method: 'PUT', headers: H, body: JSON.stringify({ password: pw }),
      })
      if (!r.ok) return reply(req, { error: 'update_failed', detail: (await r.text()).slice(0, 200) }, 502)
      return reply(req, { ok: true })
    }

    return reply(req, { error: 'unknown_action' }, 400)
  } catch (e) {
    return reply(req, { error: 'server_error', detail: String(e).slice(0, 300) }, 500)
  }
})
