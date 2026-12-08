import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate } from '../lib/dates'

// فحوصات اللابات — بتقرا من جدول laptop_checks اللي بيتغذّى من أداة الفحص laptop-check
const CHECK_APP = 'https://laptop-check-eta.vercel.app/'

export default function Checks() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [q, setQ] = useState('')

  async function load() {
    setLoading(true)
    setMsg(null)
    const { data, error } = await supabase
      .from('laptop_checks')
      .select('serial, score, grade, tested, total, verdict, technician, report_url, checked_at, retest_specialty, prev_score, prev_grade')
      .order('checked_at', { ascending: false })
      .limit(500)
    if (error) setMsg({ type: 'error', text: error.message })
    setRows(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return rows
    return rows.filter((r) =>
      [r.serial, r.grade, r.verdict, r.technician].filter(Boolean).join(' ').toLowerCase().includes(s)
    )
  }, [rows, q])

  const reportUrl = (r) => r.report_url || CHECK_APP + '?serial=' + encodeURIComponent(r.serial || '')

  return (
    <Layout title="فحوصات اللابات">
      <div className="max-w-6xl mx-auto p-4 md:p-6" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="text-xl font-bold text-slate-800">فحوصات اللابات</h1>
          <div className="flex gap-2">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث بالسيريال أو الفني…"
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-56"
            />
            <button onClick={load} className="bg-slate-100 hover:bg-slate-200 rounded-lg px-3 py-2 text-sm">
              تحديث
            </button>
            <a
              href={CHECK_APP}
              target="_blank"
              rel="noreferrer"
              className="bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-3 py-2 text-sm"
            >
              فحص جديد
            </a>
          </div>
        </div>

        {msg && <div className="mb-3 rounded-lg bg-red-50 text-red-700 text-sm p-3">{msg.text}</div>}

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="text-right p-3">السيريال</th>
                <th className="text-right p-3">نوع الفحص</th>
                <th className="text-right p-3">الدرجة</th>
                <th className="text-right p-3">اتفحص</th>
                <th className="text-right p-3">الفني</th>
                <th className="text-right p-3">التاريخ</th>
                <th className="text-right p-3">التقرير</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    جاري التحميل…
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-6 text-center text-slate-500">
                    مفيش فحوصات لسه. أول ما يتسجل فحص من أداة الفحص هيظهر هنا.
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <tr key={r.serial} className="border-t border-slate-100 hover:bg-slate-50">
                  <td className="p-3 font-mono text-xs">{r.serial}</td>
                  <td className="p-3 text-xs text-slate-600">
                    {r.retest_specialty ? (
                      <>
                        <span className="text-amber-700 font-bold">فحص بعد صيانة {r.retest_specialty}</span>
                        {r.prev_score != null && (
                          <div className="text-slate-500">الفحص الكامل السابق: {r.prev_score} / {r.prev_grade || '—'}</div>
                        )}
                      </>
                    ) : (
                      'فحص كامل'
                    )}
                  </td>
                  <td className="p-3">
                    <span className="font-semibold">{r.score ?? '—'}</span>
                    {r.grade ? <span className="text-slate-500"> · {r.grade}</span> : null}
                  </td>
                  <td className="p-3 text-slate-600">
                    {r.tested != null && r.total != null ? `${r.tested} / ${r.total}` : '—'}
                  </td>
                  <td className="p-3 text-slate-600">{r.technician || '—'}</td>
                  <td className="p-3 text-slate-600">{r.checked_at ? formatDate(r.checked_at) : '—'}</td>
                  <td className="p-3">
                    <a href={reportUrl(r)} target="_blank" rel="noreferrer" className="text-blue-600 hover:underline">
                      افتح
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  )
}
