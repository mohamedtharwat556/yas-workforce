import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'

// إدارة الفنيين (مشرف): إضافة فني/صيانة، تعديل الاسم والتخصص، إيقاف وتشغيل
const SPECIALTIES = ['بطارية', 'لابات', 'شاشات', 'كسور', 'رش لابات', 'لابات + تفيم']

async function callAdmin(body) {
  const { data, error } = await supabase.functions.invoke('admin-technicians', { body })
  if (error) {
    let msg = error.message || 'خطأ في الاتصال'
    try {
      const ctx = error.context
      if (ctx && typeof ctx.json === 'function') {
        const j = await ctx.json()
        if (j && (j.error || j.detail)) msg = [j.error, j.detail].filter(Boolean).join(' — ')
      }
    } catch (e) { /* ignore */ }
    throw new Error(msg)
  }
  if (data && data.error) throw new Error([data.error, data.detail].filter(Boolean).join(' — '))
  return data
}

export default function Technicians() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)
  const [edit, setEdit] = useState(null)
  const [form, setForm] = useState({ full_name: '', specialty: '', role: 'technician', password: '', email: '' })
  const [created, setCreated] = useState(null)
  const [pw, setPw] = useState(null)
  const [pwBusy, setPwBusy] = useState(false)

  async function load() {
    setLoading(true)
    try {
      const d = await callAdmin({ action: 'list' })
      setRows(d?.rows ?? [])
    } catch (e) {
      setMsg({ type: 'error', text: e.message })
    }
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function create(e) {
    e.preventDefault()
    setMsg(null)
    setCreated(null)
    setBusy('create')
    try {
      const d = await callAdmin({ ...form, action: 'create' })
      setCreated({ name: form.full_name, email: d?.email })
      setForm({ full_name: '', specialty: '', role: 'technician', password: '', email: '' })
      setMsg({ type: 'ok', text: 'تمت الإضافة.' })
      load()
    } catch (e2) {
      setMsg({ type: 'error', text: e2.message })
    }
    setBusy(null)
  }

  async function saveEdit() {
    setBusy(edit.id)
    setMsg(null)
    try {
      await callAdmin({ action: 'update', id: edit.id, full_name: edit.full_name, specialty: edit.specialty })
      setMsg({ type: 'ok', text: 'تم التعديل.' })
      setEdit(null)
      load()
    } catch (e) {
      setMsg({ type: 'error', text: e.message })
    }
    setBusy(null)
  }

  async function savePassword() {
    if (!pw) return
    if ((pw.value || '').length < 8) { setMsg({ type: 'error', text: 'الباسورد لازم 8 حروف على الأقل.' }); return }
    setPwBusy(true)
    setMsg(null)
    try {
      await callAdmin({ action: 'set_password', id: pw.id, password: pw.value })
      setMsg({ type: 'ok', text: 'باسورد ' + (pw.name || 'الفني') + ' اتغيّر. سلّمه الباسورد الجديد، وهو يقدر يغيّره من صفحة «تغيير الباسورد».' })
      setPw(null)
    } catch (e) {
      setMsg({ type: 'error', text: e.message })
    }
    setPwBusy(false)
  }

  async function toggle(row) {
    setBusy(row.id)
    setMsg(null)
    try {
      const action = row.status === 'active' ? 'disable' : 'enable'
      await callAdmin({ action, id: row.id })
      setMsg({ type: 'ok', text: action === 'disable' ? 'الحساب اتوقف.' : 'الحساب اتشغّل.' })
      load()
    } catch (e) {
      setMsg({ type: 'error', text: e.message })
    }
    setBusy(null)
  }

  return (
    <Layout title="إدارة الفنيين">
      <div className="max-w-5xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">إدارة الفنيين</h1>
        <p className="text-sm text-slate-500 mb-4">
          إضافة فني أو مسؤول صيانة، تعديل الاسم والتخصص، وإيقاف/تشغيل الحساب. الفني بيدخل أداة الفحص بنفس الاسم والباسورد.
        </p>

        {msg && (
          <p className={'rounded-lg text-sm p-3 mb-4 ' + (msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>
            {msg.text}
          </p>
        )}
        {created && (
          <p className="rounded-lg bg-amber-50 text-amber-900 text-sm p-3 mb-4">
            الحساب اتعمل: <b>{created.name}</b> — الإيميل الداخلي: <b dir="ltr">{created.email}</b>. سلّم الفني الاسم والباسورد اللي كتبتهم.
          </p>
        )}

        <form onSubmit={create} className="rounded-xl bg-white border border-slate-200 p-4 mb-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-slate-500">الاسم (زي ما هيكتبه في أداة الفحص)</label>
            <input value={form.full_name} onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="مثال: أحمد طه" required />
          </div>
          <div>
            <label className="text-xs text-slate-500">التخصص</label>
            <select value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })}
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" required>
              <option value="">اختار…</option>
              {SPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500">الدور</label>
            <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm">
              <option value="technician">فني</option>
              <option value="maintenance">مسؤول صيانة</option>
            </select>
          </div>
          <div>
            <label className="text-xs text-slate-500">باسورد مبدئي (8 حروف على الأقل)</label>
            <input value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} type="text"
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="باسورد تسليمه للفني" minLength={8} required />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs text-slate-500">إيميل داخلي (اختياري — لو سيبتة فاضي هيتولّد تلقائي)</label>
            <input value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} dir="ltr"
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="name@yas.local" />
          </div>
          <div className="sm:col-span-2">
            <button type="submit" disabled={busy === 'create'}
              className="btn-primary px-5 py-2 text-sm disabled:opacity-60">
              {busy === 'create' ? 'بيضيف…' : 'إضافة'}
            </button>
          </div>
        </form>

        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : (
          <>
          {pw && (
            <div className="mb-3 rounded-xl border border-amber-300 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-900 mb-2">إعادة تعيين باسورد: {pw.name}</p>
              <p className="text-xs text-slate-600 mb-3">اكتب باسورد مبدئي (8 حروف على الأقل) وسلّمه للفني. مش محتاج إيميل ولا رسالة.</p>
              <div className="flex flex-wrap items-center gap-2">
                <input value={pw.value} onChange={(e) => setPw({ ...pw, value: e.target.value })} dir="ltr"
                  className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-56" placeholder="باسورد مبدئي" />
                <button onClick={savePassword} disabled={pwBusy} className="btn-primary px-4 py-2 text-xs disabled:opacity-60">
                  {pwBusy ? 'بيغيّر…' : 'تعيين الباسورد'}
                </button>
                <button onClick={() => setPw(null)} className="btn-outline px-4 py-2 text-xs">إلغاء</button>
              </div>
            </div>
          )}
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="p-3 text-right">الاسم</th>
                  <th className="p-3 text-right">التخصص</th>
                  <th className="p-3 text-right">الدور</th>
                  <th className="p-3 text-right">الحالة</th>
                  <th className="p-3 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-3">
                      {edit?.id === r.id ? (
                        <input value={edit.full_name} onChange={(e) => setEdit({ ...edit, full_name: e.target.value })}
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm w-40" />
                      ) : (
                        <span className="font-semibold text-slate-800">{r.full_name || r.name_ar || '—'}</span>
                      )}
                    </td>
                    <td className="p-3">
                      {edit?.id === r.id ? (
                        <select value={edit.specialty || ''} onChange={(e) => setEdit({ ...edit, specialty: e.target.value })}
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm">
                          <option value="">—</option>
                          {SPECIALTIES.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                      ) : (
                        <span className="text-slate-600">{r.specialty || '—'}</span>
                      )}
                    </td>
                    <td className="p-3 text-slate-600">{r.role === 'maintenance' ? 'صيانة' : 'فني'}</td>
                    <td className="p-3">
                      <span className={'text-xs font-bold ' + (r.status === 'active' ? 'text-emerald-700' : 'text-red-700')}>
                        {r.status === 'active' ? 'شغّال' : 'موقوف'}
                      </span>
                    </td>
                    <td className="p-3">
                      <div className="flex flex-wrap gap-2">
                        {edit?.id === r.id ? (
                          <>
                            <button onClick={saveEdit} disabled={busy === r.id} className="btn-primary px-3 py-1 text-xs">حفظ</button>
                            <button onClick={() => setEdit(null)} className="btn-outline px-3 py-1 text-xs">إلغاء</button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => setEdit({ id: r.id, full_name: r.full_name || r.name_ar || '', specialty: r.specialty || '' })}
                              className="btn-outline px-3 py-1 text-xs">تعديل</button>
                            <button onClick={() => { setPw({ id: r.id, name: r.full_name || r.name_ar || '', value: '' }); setMsg(null) }}
                              className="btn-outline px-3 py-1 text-xs">باسورد</button>
                            <button onClick={() => toggle(r)} disabled={busy === r.id}
                              className={'px-3 py-1 text-xs rounded-lg ' + (r.status === 'active' ? 'bg-red-600 text-white' : 'bg-emerald-600 text-white') + ' disabled:opacity-60'}>
                              {r.status === 'active' ? 'إيقاف' : 'تشغيل'}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr><td colSpan={5} className="p-6 text-center text-slate-500">مفيش فنيين مسجلين.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          </>
        )}
      </div>
    </Layout>
  )
}
