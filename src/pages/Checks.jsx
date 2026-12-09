import { Fragment, useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate } from '../lib/dates'
import { parseDisk } from '../lib/disk'

// فحوصات اللابات — بتقرا من جدول laptop_checks اللي بيتغذّى من أداة الفحص laptop-check
const CHECK_APP = 'https://laptop-check-eta.vercel.app/'


function healthColor(p) {
  if (p == null) return 'text-slate-500'
  if (p <= 70) return 'text-red-600'
  if (p <= 85) return 'text-amber-600'
  return 'text-green-600'
}
function diskColor(h) {
  const s = String(h || '').toLowerCase()
  if (s.includes('unhealth') || s.includes('bad') || s.includes('fail')) return 'text-red-600'
  if (s.includes('warn')) return 'text-amber-600'
  return 'text-green-600'
}
function tempColor(t) {
  if (t == null) return 'text-slate-500'
  if (t >= 80) return 'text-red-600'
  if (t >= 70) return 'text-amber-600'
  return 'text-green-600'
}

function Readings({ raw }) {
  if (!raw) return <span className="text-xs text-slate-500">مفيش قراءات تفصيلية للسجل ده.</span>
  const b = raw.battery || {}
  const ram = raw.ram || {}
  const disks = Array.isArray(raw.disks) ? raw.disks : []
  return (
    <div className="grid gap-3 md:grid-cols-3 text-xs">
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <div className="text-slate-500 mb-1">البطارية</div>
        <div className={`text-lg font-bold ${healthColor(b.healthPercent)}`}>
          {b.healthPercent != null ? `${b.healthPercent}%` : '—'}
        </div>
        <div className="text-slate-600">{b.full != null && b.design != null ? `${b.full} / ${b.design} mWh` : '—'}</div>
        <div className="text-slate-600">دورات: {b.cycles != null ? b.cycles : '—'}</div>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <div className="text-slate-500 mb-1">الرام والمذربورد</div>
        <div className="text-slate-800 font-semibold">
          {ram.totalGB != null ? `${ram.totalGB} GB` : '—'}
          {ram.type ? ` · ${ram.type}` : ''}
          {ram.speed ? ` · ${ram.speed} MHz` : ''}
        </div>
        <div className="text-slate-600">{[raw.boardMaker, raw.board].filter(Boolean).join(' ') || '—'}</div>
        <div className="text-slate-600">{[raw.maker, raw.model].filter(Boolean).join(' ') || ''}</div>
      </div>
      <div className="bg-white rounded-lg border border-slate-200 p-3">
        <div className="text-slate-500 mb-1">المعالج</div>
        <div className="text-slate-800">{raw.cpu || '—'}</div>
        <div className={tempColor(raw.cpuTemp)}>
          حرارة المعالج: {raw.cpuTemp != null ? `${raw.cpuTemp}°` : 'غير متاحة'}
        </div>
      </div>
      <div className="md:col-span-3 bg-white rounded-lg border border-slate-200 p-3 overflow-x-auto">
        <div className="text-slate-500 mb-2">الأقراص</div>
        {disks.length === 0 && <div className="text-slate-500">مفيش بيانات قرص.</div>}
        {disks.length > 0 && (
          <table className="w-full min-w-[520px] text-xs">
            <thead className="text-slate-500">
              <tr>
                <th className="text-right p-1">الماركة</th>
                <th className="text-right p-1">الموديل</th>
                <th className="text-right p-1">النوع</th>
                <th className="text-right p-1">السعة</th>
                <th className="text-right p-1">الحالة</th>
                <th className="text-right p-1">الحرارة</th>
                <th className="text-right p-1">الاستهلاك</th>
                <th className="text-right p-1">ساعات التشغيل</th>
              </tr>
            </thead>
            <tbody>
              {disks.map((d, i) => {
                const p = parseDisk(d)
                return (
                  <tr key={i} className="border-t border-slate-100">
                    <td className="p-1">{p.brand || '—'}</td>
                    <td className="p-1 font-mono">{d.model || p.model || '—'}</td>
                    <td className="p-1 whitespace-nowrap">{p.type || '—'}</td>
                    <td className="p-1 whitespace-nowrap">{p.size || '—'}</td>
                    <td className={`p-1 font-semibold ${diskColor(d.health)}`}>{p.health || '—'}</td>
                    <td className={`p-1 font-semibold ${tempColor(d.temp)}`}>{d.temp != null ? `${d.temp}°` : '—'}</td>
                    <td className="p-1">{d.wear != null ? `${d.wear}%` : '—'}</td>
                    <td className="p-1">{d.hours != null ? d.hours : '—'}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}

export default function Checks() {
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [tab, setTab] = useState('prod')

  async function load() {
    setLoading(true)
    setMsg(null)
    const { data, error } = await supabase
      .from('laptop_checks')
      .select('serial, score, grade, tested, total, verdict, technician, report_url, checked_at, retest_specialty, prev_score, prev_grade, raw')
      .order('checked_at', { ascending: false })
      .limit(500)
    if (error) setMsg({ type: 'error', text: error.message })
    setRows(data ?? [])
    setLoading(false)
  }

  useEffect(() => {
    load()
  }, [])

  const tabRows = useMemo(() => {
    if (tab === 'maint') return rows.filter((r) => r.retest_specialty)
    return rows
  }, [rows, tab])

  const filtered = useMemo(() => {
    const s = q.trim().toLowerCase()
    if (!s) return tabRows
    return tabRows.filter((r) =>
      [r.serial, r.grade, r.verdict, r.technician].filter(Boolean).join(' ').toLowerCase().includes(s)
    )
  }, [tabRows, q])

  const reportUrl = (r) => r.report_url || CHECK_APP + '?serial=' + encodeURIComponent(r.serial || '')

  return (
    <Layout title="فحوصات اللابات">
      <div className="max-w-6xl mx-auto p-4 md:p-6" dir="rtl">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <h1 className="hidden text-xl font-bold text-slate-800 md:block">فحوصات اللابات</h1>
          <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="ابحث بالسيريال أو الفني…"
              className="border border-slate-300 rounded-lg px-3 py-2 text-sm w-full sm:w-56"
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

        <div className="mb-4 flex w-full gap-1 rounded-xl bg-slate-100 p-1 sm:w-auto sm:inline-flex">
          <button
            type="button"
            onClick={() => setTab('prod')}
            aria-pressed={tab === 'prod'}
            className={`flex-1 sm:flex-none whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === 'prod' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            الإنتاجية
          </button>
          <button
            type="button"
            onClick={() => setTab('maint')}
            aria-pressed={tab === 'maint'}
            className={`flex-1 sm:flex-none whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold ${
              tab === 'maint' ? 'bg-white text-slate-800 shadow-sm' : 'text-slate-600 hover:text-slate-800'
            }`}
          >
            الصيانة
          </button>
        </div>

        {msg && <div className="mb-3 rounded-lg bg-red-50 text-red-700 text-sm p-3">{msg.text}</div>}

        <div className="bg-white rounded-xl shadow-sm overflow-x-auto">
          <table className="w-full min-w-[680px] text-sm">
            <thead className="bg-slate-50 text-slate-600">
              <tr>
                <th className="whitespace-nowrap text-right p-3">السيريال</th>
                <th className="whitespace-nowrap text-right p-3">نوع الفحص</th>
                <th className="whitespace-nowrap text-right p-3">الدرجة</th>
                <th className="whitespace-nowrap text-right p-3">اتفحص</th>
                <th className="whitespace-nowrap text-right p-3">الفني</th>
                <th className="whitespace-nowrap text-right p-3">التاريخ</th>
                <th className="whitespace-nowrap text-right p-3">القراءات</th>
                <th className="whitespace-nowrap text-right p-3">التقرير</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-500">
                    جاري التحميل…
                  </td>
                </tr>
              )}
              {!loading && filtered.length === 0 && (
                <tr>
                  <td colSpan={8} className="p-6 text-center text-slate-500">
                    {tab === 'maint'
                      ? 'مفيش فحوصات صيانة مسجلة. الفحص اللي بيتعمل بعد الصيانة بيظهر هنا.'
                      : 'مفيش فحوصات لسه. أول ما يتسجل فحص من أداة الفحص هيظهر هنا.'}
                  </td>
                </tr>
              )}
              {filtered.map((r) => (
                <Fragment key={r.serial}>
                <tr className="border-t border-slate-100 hover:bg-slate-50">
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
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => setOpen(open === r.serial ? null : r.serial)}
                      className="rounded-lg bg-slate-100 hover:bg-slate-200 px-2 py-1 text-xs"
                    >
                      {open === r.serial ? 'إخفاء' : 'اعرض'}
                    </button>
                  </td>
                </tr>
                {open === r.serial && (
                  <tr className="bg-slate-50 border-t border-slate-100">
                    <td colSpan={8} className="p-3">
                      <Readings raw={r.raw} />
                    </td>
                  </tr>
                )}
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </Layout>
  )
}
