import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { useAuth } from '../context/AuthContext'
import { formatDate } from '../lib/dates'

// صفحة الفني: فحوصاته هو بس + عدّاد إنتاجية
const CHECK_APP = 'https://laptop-check-eta.vercel.app/'

export default function TechnicianDashboard() {
  const { profile } = useAuth()
  const [rows, setRows] = useState([])
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)

  const myName = String(profile?.full_name || '').trim()

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      setMsg(null)
      if (!myName) {
        setRows([])
        setLoading(false)
        return
      }
      const { data, error } = await supabase
        .from('laptop_checks')
        .select('serial, score, grade, tested, total, verdict, technician, technician_id, report_url, checked_at')
        .order('checked_at', { ascending: false })
        .limit(500)
      if (!active) return
      if (error) {
        setMsg({ type: 'error', text: error.message })
        setRows([])
      } else {
        const mine = (data ?? []).filter((r) =>
          (r.technician_id && profile?.id ? r.technician_id === profile.id : String(r.technician || '').trim() === myName)
        )
        setRows(mine)
      }
      setLoading(false)
    }
    load()
    return () => {
      active = false
    }
  }, [myName, profile?.id])

  const [lap, setLap] = useState([])
  useEffect(() => {
    let active = true
    if (!profile?.id) {
      setLap([])
      return () => { active = false }
    }
    supabase
      .from('lap_serials')
      .select('id, serial, laptop_type, productive, in_maintenance, distribution_state, retest_specialty, maintenance_specialty')
      .eq('current_technician_id', profile.id)
      .limit(500)
      .then(({ data }) => { if (active) setLap(data ?? []) })
    return () => { active = false }
  }, [profile?.id])

  const laps = useMemo(
    () => ({
      productive: lap.filter((r) => r.productive).length,
      maintenance: lap.filter((r) => r.in_maintenance).length,
      open: lap.filter((r) => !r.productive && !r.in_maintenance).length,
    }),
    [lap]
  )

  const stats = useMemo(() => {
    const scored = rows.filter((r) => typeof r.score === 'number')
    const avg = scored.length ? Math.round(scored.reduce((a, r) => a + r.score, 0) / scored.length) : null
    return { count: rows.length, avg, last: rows[0]?.checked_at ?? null }
  }, [rows])

  const retestBySerial = useMemo(
    () => Object.fromEntries(lap.filter((r) => r.retest_specialty).map((r) => [r.serial, r.retest_specialty])),
    [lap]
  )

  const startUrl = (r) =>
    CHECK_APP +
    '?serial=' +
    encodeURIComponent(r.serial || '') +
    (r.retest_specialty ? '&retest=' + encodeURIComponent(r.retest_specialty) : '')

  const openLaps = useMemo(() => lap.filter((r) => !r.productive), [lap])

  const reportUrl = (r) =>
    r.report_url ||
    CHECK_APP +
      '?serial=' +
      encodeURIComponent(r.serial || '') +
      (retestBySerial[r.serial] ? '&retest=' + encodeURIComponent(retestBySerial[r.serial]) : '')

  return (
    <Layout title="فحوصاتي">
      <div className="max-w-5xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">فحوصاتي</h1>
        <p className="text-sm text-slate-500 mb-4">كل الفحوصات اللي اتعملت باسمك، وإنتاجيتك.</p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
          <div className="rounded-xl bg-white border border-emerald-200 p-4">
            <p className="text-xs text-slate-400">فحوصات مكتملة (اعتمدها المشرف كإنتاجية)</p>
            <p className="text-2xl font-bold text-emerald-700">{laps.productive}</p>
          </div>
          <div className="rounded-xl bg-white border border-amber-200 p-4">
            <p className="text-xs text-slate-400">في الصيانة</p>
            <p className="text-2xl font-bold text-amber-700">{laps.maintenance}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-400">عندي دلوقتي (بانتظار المشرف)</p>
            <p className="text-2xl font-bold text-slate-800">{laps.open}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-5">
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-400">عدد الفحوصات</p>
            <p className="text-2xl font-bold text-slate-800">{stats.count}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-400">متوسط الدرجة</p>
            <p className="text-2xl font-bold text-slate-800">{stats.avg ?? '—'}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-4">
            <p className="text-xs text-slate-400">آخر فحص</p>
            <p className="text-sm font-bold text-slate-800">{stats.last ? formatDate(stats.last) : '—'}</p>
          </div>
        </div>

        <div className="mb-5">
          <h2 className="text-sm font-bold text-slate-700 mb-2">لابات عندي</h2>
          {openLaps.length === 0 ? (
            <p className="rounded-lg bg-slate-50 text-slate-500 text-sm p-4">مفيش لابات مطلوبة منك دلوقتي.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
              <table className="w-full text-sm">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="p-3 text-right">السيريال</th>
                    <th className="p-3 text-right">النوع</th>
                    <th className="p-3 text-right">الحالة</th>
                    <th className="p-3 text-right">إجراء</th>
                  </tr>
                </thead>
                <tbody>
                  {openLaps.map((r) => (
                    <tr key={r.id} className="border-t border-slate-100">
                      <td className="p-3 font-mono" dir="ltr">{r.serial}</td>
                      <td className="p-3 text-slate-600" dir="ltr">{r.laptop_type || '—'}</td>
                      <td className="p-3 text-xs">
                        {r.retest_specialty ? (
                          <span className="font-bold text-amber-700">راجع من صيانة {r.retest_specialty}</span>
                        ) : r.in_maintenance ? (
                          <span className="text-blue-700">في الصيانة {r.maintenance_specialty || ''}</span>
                        ) : (
                          <span className="text-slate-600">لسه ما اتحصش</span>
                        )}
                      </td>
                      <td className="p-3">
                        {r.in_maintenance ? (
                          <span className="text-xs text-slate-400">مستني الصيانة</span>
                        ) : (
                          <a href={startUrl(r)} target="_blank" rel="noreferrer" className="btn-primary px-3 py-1.5 text-xs inline-block">
                            ابدأ فحص
                          </a>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {msg?.type === 'error' && (
          <p className="rounded-lg bg-red-50 text-red-700 text-sm p-3 mb-4">{msg.text}</p>
        )}

        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : rows.length === 0 ? (
          <p className="rounded-lg bg-slate-50 text-slate-500 text-sm p-4">
            مفيش فحوصات مسجّلة باسمك لسه. افتح أداة الفحص من لينك ياس وابدأ فحص.
          </p>
        ) : (
          <div className="table-wrap rounded-xl border border-slate-200 bg-white overflow-x-auto">
            <table className="table table-cards w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-slate-500">
                  <th className="p-3 text-right">السيريال</th>
                  <th className="p-3 text-right">الدرجة</th>
                  <th className="p-3 text-right">اتفحص</th>
                  <th className="p-3 text-right">التاريخ</th>
                  <th className="p-3 text-right">التقرير</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.serial + r.checked_at} className="border-t border-slate-100">
                    <td className="p-3 font-mono" dir="ltr" data-label="السيريال">{r.serial}</td>
                    <td className="p-3 font-bold" dir="ltr" data-label="الدرجة">
                      {r.score} · {r.grade}
                    </td>
                    <td className="p-3 text-slate-600" dir="ltr" data-label="اتفحص">
                      {r.tested} / {r.total}
                    </td>
                    <td className="p-3 text-slate-600" data-label="التاريخ">{formatDate(r.checked_at)}</td>
                    <td className="p-3" data-label="التقرير">
                      <a href={reportUrl(r)} target="_blank" rel="noreferrer" className="text-emerald-700 underline">
                        افتح
                      </a>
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
