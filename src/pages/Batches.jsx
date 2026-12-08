import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'

// تقرير الدفعة: فحوصات نفس اليوم لنفس الفني = دفعة واحدة.
// اللابات المُرسلة بس + ساعة الإرسال (وقت وصول الفحص) + ساعة الوصول (وقت اعتماد الإدخال) + اسم الفني.
function hhmm(v) {
  if (!v) return '—'
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0')
}
function dayKey(v) {
  const d = new Date(v)
  if (Number.isNaN(d.getTime())) return '—'
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0')
}

export default function Batches() {
  const { profile, role } = useAuth()
  const [checks, setChecks] = useState([])
  const [arrivals, setArrivals] = useState({})
  const [events, setEvents] = useState({})
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const [c, s, e, ev] = await Promise.all([
        supabase.from('laptop_checks').select('serial, score, grade, tested, total, technician, technician_id, report_url, checked_at, retest_specialty').order('checked_at', { ascending: false }).limit(500),
        supabase.from('lap_serials').select('serial, entry_id'),
        supabase.from('production_entries').select('id, reviewed_at, status'),
        supabase.from('lap_events').select('serial, action, to_state, actor_name, note, created_at').order('created_at', { ascending: false }).limit(1000),
      ])
      if (!active) return
      if (c.error) {
        setMsg({ type: 'error', text: c.error.message })
        setChecks([])
      } else {
        const entryById = Object.fromEntries((e.data ?? []).map((x) => [x.id, x]))
        const arr = {}
        for (const row of s.data ?? []) {
          const entry = entryById[row.entry_id]
          if (entry && entry.reviewed_at) arr[row.serial] = entry.reviewed_at
        }
        setArrivals(arr)
        const evm = {}
        for (const row of ev.data ?? []) {
          if (!evm[row.serial]) evm[row.serial] = row
        }
        setEvents(evm)
        setChecks(c.data ?? [])
      }
      setLoading(false)
    }
    load()
    return () => { active = false }
  }, [])

  const groups = useMemo(() => {
    const mine = String(profile?.full_name || '').trim()
    const rows = role === 'technician'
      ? checks.filter((r) => (r.technician_id && profile?.id ? r.technician_id === profile.id : String(r.technician || '').trim() === mine))
      : checks
    const map = new Map()
    for (const r of rows) {
      const key = dayKey(r.checked_at) + '|' + (r.technician || '—')
      if (!map.has(key)) map.set(key, { day: dayKey(r.checked_at), tech: r.technician || '—', rows: [] })
      map.get(key).rows.push(r)
    }
    return [...map.values()].sort((a, b) => (a.day < b.day ? 1 : -1))
  }, [checks, role, profile])

  return (
    <Layout title="تقرير الدفعة">
      <div className="max-w-6xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800">تقرير الدفعة</h1>
        <p className="text-sm text-slate-500 mb-1">فحوصات نفس اليوم لنفس الفني = دفعة. اللابات المُرسلة بس، مع ساعة الإرسال وساعة الوصول.</p>
        <p className="text-sm font-bold text-emerald-700 mb-4">الإنتاجية بتتسجل تلقائي من أداة الفحص.</p>
        {msg?.type === 'error' && <p className="rounded-lg bg-red-50 text-red-700 text-sm p-3 mb-4">{msg.text}</p>}
        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : groups.length === 0 ? (
          <p className="rounded-lg bg-slate-50 text-slate-500 text-sm p-4">مفيش دفعات مُرسلة لسه.</p>
        ) : (
          <div className="space-y-5">
            {groups.map((g) => (
              <div key={g.day + g.tech} className="rounded-xl border border-slate-200 bg-white overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-50 px-4 py-3">
                  <p className="font-bold text-slate-800">دفعة {g.day} · الفني: {g.tech}</p>
                  <p className="text-xs text-slate-500">عدد الأجهزة: {g.rows.length} · أول إرسال {hhmm(g.rows[g.rows.length - 1]?.checked_at)} · آخر إرسال {hhmm(g.rows[0]?.checked_at)}</p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="text-slate-500">
                        <th className="p-3 text-right">السيريال</th>
                        <th className="p-3 text-right">الدرجة</th>
                        <th className="p-3 text-right">اتفحص</th>
                        <th className="p-3 text-right">ساعة الإرسال</th>
                        <th className="p-3 text-right">ساعة الوصول</th>
                        <th className="p-3 text-right">آخر خطوة</th>
                        <th className="p-3 text-right">التقرير</th>
                      </tr>
                    </thead>
                    <tbody>
                      {g.rows.map((r) => (
                        <tr key={r.serial + r.checked_at} className="border-t border-slate-100">
                          <td className="p-3 font-mono" dir="ltr">{r.serial}</td>
                          <td className="p-3 font-bold" dir="ltr">{r.score} · {r.grade}</td>
                          <td className="p-3 text-slate-600" dir="ltr">{r.tested}/{r.total}</td>
                          <td className="p-3" dir="ltr">{hhmm(r.checked_at)}</td>
                          <td className="p-3" dir="ltr">{arrivals[r.serial] ? hhmm(arrivals[r.serial]) : '—'}</td>
                          <td className="p-3 text-xs text-slate-600">
                            {events[r.serial]
                              ? (events[r.serial].actor_name || '—') + ' · ' + (events[r.serial].note || events[r.serial].action) + ' · ' + hhmm(events[r.serial].created_at)
                              : '—'}
                            {r.retest_specialty ? ' (فحص بعد صيانة ' + r.retest_specialty + ')' : ''}
                          </td>
                          <td className="p-3">{r.report_url ? <a href={r.report_url} target="_blank" rel="noreferrer" className="text-emerald-700 underline">افتح</a> : '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </Layout>
  )
}
