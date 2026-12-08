import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate } from '../lib/dates'

// إغلاق الوردية (مشرف): كام فحص النهاردة، كام معلّق على جهاز كل فني، كام راجع من صيانة
export default function ShiftClose() {
  const [checks, setChecks] = useState([])
  const [queue, setQueue] = useState([])
  const [back, setBack] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [at, setAt] = useState(null)

  async function load() {
    setLoading(true)
    setMsg(null)
    const start = new Date()
    start.setHours(0, 0, 0, 0)
    const [{ data: h, error: e1 }, { data: q }, { data: b, error: e3 }] = await Promise.all([
      supabase
        .from('laptop_check_history')
        .select('serial, technician, technician_id, score, checked_at, retest_specialty')
        .gte('checked_at', start.toISOString())
        .order('checked_at', { ascending: false })
        .limit(2000),
      supabase.from('technician_device_queue').select('technician_id, technician_name, queued, last_seen').order('queued', { ascending: false }).limit(200),
      supabase
        .from('lap_serials')
        .select('serial, laptop_type, maintenance_specialty, retest_specialty, maintenance_done_at, distribution_state, current_technician_id, productive')
        .eq('distribution_state', 'maintenance_queue')
        .eq('productive', false)
        .limit(500),
    ])
    if (e1) setMsg({ type: 'error', text: e1.message })
    if (e3) setMsg({ type: 'error', text: e3.message })
    setChecks(h ?? [])
    setQueue(q ?? [])
    setBack(b ?? [])
    setAt(new Date())
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  const byTech = useMemo(() => {
    const m = new Map()
    for (const c of checks) {
      const k = c.technician || 'بدون اسم'
      const cur = m.get(k) || { name: k, count: 0, retest: 0, last: null }
      cur.count += 1
      if (c.retest_specialty) cur.retest += 1
      if (!cur.last || String(c.checked_at) > String(cur.last)) cur.last = c.checked_at
      m.set(k, cur)
    }
    return [...m.values()].sort((a, b) => b.count - a.count)
  }, [checks])

  const pendingTotal = queue.reduce((a, r) => a + (r.queued || 0), 0)

  return (
    <Layout title="إغلاق الوردية">
      <div className="max-w-5xl mx-auto p-4 md:p-6" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
          <h1 className="text-xl font-bold text-slate-800">إغلاق الوردية</h1>
          <button onClick={load} className="btn-outline px-3 py-1.5 text-sm">تحديث</button>
        </div>
        <p className="text-sm text-slate-500 mb-4">
          {at ? 'آخر تحديث: ' + at.toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }) : ''} — أرقام اليوم من ساعة 12 بالليل.
        </p>

        {msg && <p className="rounded-lg bg-red-50 text-red-700 text-sm p-3 mb-4">{msg.text}</p>}

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
          <div className="rounded-xl bg-white border border-emerald-200 p-4">
            <p className="text-xs text-slate-400">فحوصات النهاردة</p>
            <p className="text-2xl font-bold text-emerald-700">{checks.length}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-400">فنيين فحصوا</p>
            <p className="text-2xl font-bold text-slate-800">{byTech.length}</p>
          </div>
          <div className="rounded-xl bg-white border border-amber-200 p-4">
            <p className="text-xs text-slate-400">معلّق على أجهزة الفنيين</p>
            <p className="text-2xl font-bold text-amber-700">{pendingTotal}</p>
          </div>
          <div className="rounded-xl bg-white border border-blue-200 p-4">
            <p className="text-xs text-slate-400">راجع من صيانة</p>
            <p className="text-2xl font-bold text-blue-700">{back.length}</p>
          </div>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : (
          <div className="space-y-6">
            <div>
              <h2 className="text-sm font-bold text-slate-700 mb-2">إنتاجية النهاردة لكل فني</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3 text-right">الفني</th>
                      <th className="p-3 text-right">عدد الفحوصات</th>
                      <th className="p-3 text-right">منها بعد صيانة</th>
                      <th className="p-3 text-right">آخر فحص</th>
                    </tr>
                  </thead>
                  <tbody>
                    {byTech.map((t) => (
                      <tr key={t.name} className="border-t border-slate-100">
                        <td className="p-3 font-semibold text-slate-800">{t.name}</td>
                        <td className="p-3 font-bold text-emerald-700">{t.count}</td>
                        <td className="p-3 text-slate-600">{t.retest}</td>
                        <td className="p-3 text-slate-500 text-xs">{t.last ? formatDate(t.last) : '—'}</td>
                      </tr>
                    ))}
                    {!byTech.length && (
                      <tr><td colSpan={4} className="p-6 text-center text-slate-500">مفيش فحوصات النهاردة لسه.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-bold text-slate-700 mb-2">فحوصات معلّقة على جهاز كل فني</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3 text-right">الفني</th>
                      <th className="p-3 text-right">معلّق على الجهاز</th>
                      <th className="p-3 text-right">آخر ظهور</th>
                    </tr>
                  </thead>
                  <tbody>
                    {queue.map((q) => (
                      <tr key={q.technician_id} className="border-t border-slate-100">
                        <td className="p-3 text-slate-800">{q.technician_name || '—'}</td>
                        <td className={'p-3 font-bold ' + (q.queued > 0 ? 'text-amber-700' : 'text-slate-400')}>{q.queued}</td>
                        <td className="p-3 text-slate-500 text-xs">{q.last_seen ? formatDate(q.last_seen) : '—'}</td>
                      </tr>
                    ))}
                    {!queue.length && (
                      <tr><td colSpan={3} className="p-6 text-center text-slate-500">مفيش أجهزة بلّغت عن طابورها لسه (بيتبلّغ أول ما الفني يفتح الأداة).</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            <div>
              <h2 className="text-sm font-bold text-slate-700 mb-2">راجع من الصيانة ومستني قرار</h2>
              <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
                <table className="w-full text-sm">
                  <thead className="bg-slate-50 text-slate-500">
                    <tr>
                      <th className="p-3 text-right">السيريال</th>
                      <th className="p-3 text-right">النوع</th>
                      <th className="p-3 text-right">تخصص الصيانة</th>
                      <th className="p-3 text-right">خلصت صيانة</th>
                    </tr>
                  </thead>
                  <tbody>
                    {back.map((b) => (
                      <tr key={b.serial} className="border-t border-slate-100">
                        <td className="p-3 font-mono" dir="ltr">{b.serial}</td>
                        <td className="p-3 text-slate-600" dir="ltr">{b.laptop_type || '—'}</td>
                        <td className="p-3 text-slate-600">{b.maintenance_specialty || b.retest_specialty || '—'}</td>
                        <td className="p-3 text-slate-500 text-xs">{b.maintenance_done_at ? formatDate(b.maintenance_done_at) : '—'}</td>
                      </tr>
                    ))}
                    {!back.length && (
                      <tr><td colSpan={4} className="p-6 text-center text-slate-500">مفيش لابات راجعة من الصيانة.</td></tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  )
}
