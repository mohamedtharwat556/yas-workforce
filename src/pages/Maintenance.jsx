import { useEffect, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

// صفحة الصيانة: الأجهزة اللي في مرحلة الصيانة، وزرار «خلصت ورجّعته للتست»
export default function Maintenance() {
  const { profile } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)

  async function load() {
    setLoading(true)
    const { data, error } = await supabase
      .from('lap_serials')
      .select('id, serial, laptop_type, model, stage_code, maintenance_status, maintenance_done_at, in_maintenance, maintenance_specialty, entry_id')
      .order('created_at', { ascending: false })
      .limit(500)
    if (error) setMsg({ type: 'error', text: error.message })
    const spec = String(profile?.specialty || '').trim()
    const list = (data ?? []).filter(
      (r) => r.in_maintenance === true && (!spec || r.maintenance_specialty === spec)
    )
    setRows(list)
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.specialty])

  async function done(row) {
    setBusy(row.id)
    setMsg(null)
    const { error } = await supabase.rpc('fn_maintenance_done', { p_serial_id: row.id })
    setBusy(null)
    if (error) {
      setMsg({ type: 'error', text: error.message })
      return
    }
    setMsg({ type: 'ok', text: 'تم — ' + row.serial + ' رجع للمشرف.' })
    load()
  }

  return (
    <Layout title="أجهزة الصيانة">
      <div className="max-w-5xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">أجهزة الصيانة</h1>
        <p className="text-sm text-slate-500 mb-4">
          {profile?.full_name ? profile.full_name + ' — ' : ''}
          {profile?.specialty ? 'التخصص: ' + profile.specialty : ''}
        </p>
        {msg && (
          <p className={'rounded-lg text-sm p-3 mb-4 ' + (msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>
            {msg.text}
          </p>
        )}
        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : rows.length === 0 ? (
          <p className="rounded-lg bg-slate-50 text-slate-500 text-sm p-4">مفيش أجهزة في الصيانة دلوقتي.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500">
                  <th className="p-3 text-right">السيريال</th>
                  <th className="p-3 text-right">النوع</th>
                  <th className="p-3 text-right">الموديل</th>
                  <th className="p-3 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-3 font-mono" dir="ltr">{r.serial}</td>
                    <td className="p-3 text-slate-600">{r.laptop_type || '—'}</td>
                    <td className="p-3 text-slate-600" dir="ltr">{r.model || '—'}</td>
                    <td className="p-3">
                      <button
                        onClick={() => done(r)}
                        disabled={busy === r.id}
                        className="rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-xs disabled:opacity-60"
                      >
                        {busy === r.id ? 'بيتحرك…' : 'خلصت ورجّعته للتست'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </Layout>
  )
}
