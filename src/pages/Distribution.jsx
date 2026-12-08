import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'

const SPECIALTIES = ['بطارية', 'لابات', 'شاشات', 'كسور', 'رش لابات']

// لوحة التوزيع (مشرف): وارد من التست ووارد من الصيانة
export default function Distribution() {
  const [tab, setTab] = useState('from_test')
  const [rows, setRows] = useState([])
  const [techs, setTechs] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)
  const [pickSpec, setPickSpec] = useState(null)
  const [pickTech, setPickTech] = useState(null)

  async function load() {
    setLoading(true)
    const state = tab === 'from_test' ? 'with_technician' : 'maintenance_queue'
    const [{ data, error }, t] = await Promise.all([
      supabase
        .from('lap_serials')
        .select('id, serial, laptop_type, model, distribution_state, maintenance_specialty, current_technician_id, productive, maintenance_status')
        .eq('distribution_state', state)
        .eq('productive', false)
        .order('created_at', { ascending: false })
        .limit(300),
      supabase.from('profiles').select('id, full_name, role, specialty').in('role', ['technician', 'maintenance']).eq('status', 'active'),
    ])
    if (error) setMsg({ type: 'error', text: error.message })
    setRows(data ?? [])
    setTechs(t.data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
    setPickSpec(null)
    setPickTech(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab])

  const names = useMemo(() => {
    const m = {}
    for (const t of techs) m[t.id] = t.full_name
    return m
  }, [techs])

  const technicians = techs.filter((t) => t.role === 'technician')

  async function assignMaintenance(row, specialty) {
    setBusy(row.id)
    setMsg(null)
    const { error } = await supabase.rpc('fn_assign_maintenance', { p_serial_id: row.id, p_specialty: specialty })
    setBusy(null)
    if (error) return setMsg({ type: 'error', text: error.message })
    setMsg({ type: 'ok', text: 'تم — ' + row.serial + ' راح لصيانة ' + specialty + '.' })
    setPickSpec(null)
    load()
  }

  async function markProductive(row) {
    setBusy(row.id)
    setMsg(null)
    const { error } = await supabase.rpc('fn_mark_productive', { p_serial_id: row.id })
    setBusy(null)
    if (error) return setMsg({ type: 'error', text: error.message })
    setMsg({ type: 'ok', text: 'تم — ' + row.serial + ' اتأكد كإنتاجية وخرج من الدورة.' })
    load()
  }

  async function sendToTechnician(row, technicianId) {
    setBusy(row.id)
    setMsg(null)
    const { error } = await supabase.rpc('fn_send_to_technician', { p_serial_id: row.id, p_technician_id: technicianId })
    setBusy(null)
    if (error) return setMsg({ type: 'error', text: error.message })
    setMsg({ type: 'ok', text: 'تم — ' + row.serial + ' رجع لـ ' + (names[technicianId] || 'الفني') + '.' })
    setPickTech(null)
    load()
  }

  return (
    <Layout title="لوحة التوزيع">
      <div className="max-w-6xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">لوحة التوزيع</h1>
        <p className="text-sm text-slate-500 mb-4">كل لاب: يا «صيانة» (تخصص) يا «إنتاجية» (خلص تمامًا واتحسب للفني).</p>

        <div className="flex gap-2 mb-4">
          <button
            type="button"
            onClick={() => setTab('from_test')}
            className={tab === 'from_test' ? 'btn-primary px-4 py-2 text-sm' : 'btn-outline px-4 py-2 text-sm'}
          >
            وارد من التست
          </button>
          <button
            type="button"
            onClick={() => setTab('from_maintenance')}
            className={tab === 'from_maintenance' ? 'btn-primary px-4 py-2 text-sm' : 'btn-outline px-4 py-2 text-sm'}
          >
            وارد من الصيانة
          </button>
        </div>

        {msg && (
          <p className={'rounded-lg text-sm p-3 mb-4 ' + (msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>
            {msg.text}
          </p>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : rows.length === 0 ? (
          <p className="rounded-lg bg-slate-50 text-slate-500 text-sm p-4">
            {tab === 'from_test' ? 'مفيش لابات واردة من التست دلوقتي.' : 'مفيش لابات راجعة من الصيانة دلوقتي.'}
          </p>
        ) : (
          <div className="overflow-x-auto card">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-slate-500">
                  <th className="p-2 text-right">السيريال</th>
                  <th className="p-2 text-right">النوع / الموديل</th>
                  <th className="p-2 text-right">الفني</th>
                  {tab === 'from_maintenance' && <th className="p-2 text-right">التخصص</th>}
                  <th className="p-2 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-2 font-mono" dir="ltr">{r.serial}</td>
                    <td className="p-2 text-slate-600">{[r.laptop_type, r.model].filter(Boolean).join(' · ')}</td>
                    <td className="p-2 text-slate-600">{names[r.current_technician_id] || '-'}</td>
                    {tab === 'from_maintenance' && <td className="p-2 text-slate-600">{r.maintenance_specialty || '-'}</td>}
                    <td className="p-2">
                      {tab === 'from_test' ? (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-outline px-3 py-1 text-xs"
                            onClick={() => setPickSpec(pickSpec === r.id ? null : r.id)}
                            disabled={busy === r.id}
                          >
                            صيانة
                          </button>
                          <button
                            type="button"
                            className="btn-primary px-3 py-1 text-xs"
                            onClick={() => markProductive(r)}
                            disabled={busy === r.id}
                          >
                            إنتاجية
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button
                            type="button"
                            className="btn-primary px-3 py-1 text-xs"
                            onClick={() => setPickTech(pickTech === r.id ? null : r.id)}
                            disabled={busy === r.id}
                          >
                            رجّع للتست
                          </button>
                        </div>
                      )}
                      {pickSpec === r.id && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {SPECIALTIES.map((s) => (
                            <button
                              key={s}
                              type="button"
                              className="btn-outline px-2 py-1 text-xs"
                              onClick={() => assignMaintenance(r, s)}
                              disabled={busy === r.id}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      )}
                      {pickTech === r.id && (
                        <div className="mt-2 flex flex-wrap gap-2">
                          {technicians.map((t) => (
                            <button
                              key={t.id}
                              type="button"
                              className="btn-outline px-2 py-1 text-xs"
                              onClick={() => sendToTechnician(r, t.id)}
                              disabled={busy === r.id}
                            >
                              {t.full_name}
                            </button>
                          ))}
                        </div>
                      )}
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
