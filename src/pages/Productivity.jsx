import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate, formatNumber, toISODate, entryOperationNames, pivotByWorker, separateByDay } from '../lib/dates'
import { exportXlsx } from '../lib/xlsx'

// صفحة الإنتاجية (للمشرف فقط).
// العد من سجل الفحوصات (laptop_check_history): كل فحص = صف، فكل فحص بيتحسب إنتاجية للفني اللي عمله.
// إدخالات production_entries القديمة بتظهر تحت كسجل تاريخي، ومش بتدخل في العد.
const APPROVED_STATUSES = ['approved', 'released', 'archived']

function checkTestName(c) {
  return c.retest_specialty ? `فحص بعد صيانة ${c.retest_specialty}` : 'فحص كامل'
}

export default function Productivity() {
  const [checks, setChecks] = useState([])
  const [entries, setEntries] = useState([])
  const [loading, setLoading] = useState(true)
  const [techFilter, setTechFilter] = useState('')
  const [day, setDay] = useState('')
  const [search, setSearch] = useState('')

  useEffect(() => {
    let active = true
    async function load() {
      setLoading(true)
      const { data: chk } = await supabase
        .from('laptop_check_history')
        .select('id, serial, score, grade, technician, checked_at, retest_specialty, report_url')
        .order('checked_at', { ascending: false })
      const { data: ent } = await supabase
        .from('production_entries')
        .select(
          'id, entry_date, status, worker_id, operation_id, quantity, employees!production_entries_worker_id_fkey(full_name), operations(name_ar), entry_operations(operation_id, quantity, operations(name_ar)), lap_serials(serial, laptop_type, operation_id, operations(name_ar))'
        )
        .in('status', APPROVED_STATUSES)
        .order('entry_date', { ascending: false })
      if (!active) return
      setChecks(chk ?? [])
      setEntries(ent ?? [])
      setLoading(false)
    }
    load()
    return () => {
      active = false
    }
  }, [])

  // صف لكل فحص
  const checkRows = useMemo(
    () =>
      checks.map((c) => ({
        name: c.technician || '—',
        date: String(c.checked_at).slice(0, 10),
        serial: c.serial,
        test: checkTestName(c),
        score: c.score,
        grade: c.grade,
        report_url: c.report_url,
      })),
    [checks]
  )

  const techs = useMemo(
    () => [...new Set(checkRows.map((r) => r.name))].sort((a, b) => a.localeCompare(b, 'ar')),
    [checkRows]
  )

  const days = useMemo(
    () => [...new Set(checkRows.map((r) => r.date))].sort((a, b) => b.localeCompare(a)),
    [checkRows]
  )

  // فلتر الفني + اليوم + البحث
  const rows = useMemo(() => {
    const q = search.trim().toLowerCase()
    return checkRows.filter((r) => {
      if (techFilter && r.name !== techFilter) return false
      if (day && r.date !== day) return false
      if (!q) return true
      return (
        r.name.toLowerCase().includes(q) ||
        String(r.serial).toLowerCase().includes(q) ||
        r.test.toLowerCase().includes(q)
      )
    })
  }, [checkRows, techFilter, day, search])

  const summary = useMemo(() => {
    const m = new Map()
    for (const r of rows) {
      const key = `${r.name}||${r.test}`
      if (!m.has(key)) m.set(key, { name: r.name, test: r.test, count: 0 })
      m.get(key).count += 1
    }
    return [...m.values()]
  }, [rows])

  const pivot = useMemo(
    () =>
      pivotByWorker(
        summary.map((r) => ({ name: r.name, operation: r.test, laps: r.count })),
        { nameLabel: 'الفني', totalLabel: 'عدد اللابات المفحوصة' }
      ),
    [summary]
  )

  const totalChecks = rows.length
  const filterSuffix = [techFilter, day].filter(Boolean).join('-')
  const exportMeta = [
    ...(techFilter ? [[`الفني: ${techFilter}`]] : []),
    ...(day ? [[`اليوم: ${day}`]] : []),
  ]

  function exportSummary() {
    exportXlsx({
      filename: `yas-productivity-summary${filterSuffix ? `-${filterSuffix}` : ''}_${toISODate(new Date())}.xlsx`,
      sheetName: 'إنتاجية الفنيين',
      meta: exportMeta,
      headers: pivot.headers,
      rows: pivot.rows,
    })
  }

  function exportDetails() {
    exportXlsx({
      filename: `yas-productivity-checks${filterSuffix ? `-${filterSuffix}` : ''}_${toISODate(new Date())}.xlsx`,
      sheetName: 'تفصيل الفحوصات',
      meta: exportMeta,
      headers: ['الفني', 'التاريخ', 'السيريال', 'نوع الفحص', 'الدرجة'],
      rows: separateByDay(
        [...rows]
          .sort((a, b) => String(a.date).localeCompare(String(b.date)))
          .map((r) => [r.name, r.date, r.serial, r.test, r.score != null ? `${r.score} · ${r.grade ?? ''}` : '—'])
      ),
    })
  }

  // ------- السجل التاريخي (production_entries) — عرض بس، مش مصدر العد -------
  const historyRows = useMemo(() => {
    const out = []
    for (const e of entries) {
      const name = e.employees?.full_name ?? '-'
      const serials = e.lap_serials ?? []
      if (!serials.length) {
        out.push({ name, date: e.entry_date, laptop_type: '—', test: entryOperationNames(e), serial: '—' })
        continue
      }
      for (const s of serials) {
        out.push({
          name,
          date: e.entry_date,
          laptop_type: s.laptop_type || '—',
          test: s.operations?.name_ar ?? e.operations?.name_ar ?? '—',
          serial: s.serial,
        })
      }
    }
    return out
  }, [entries])

  const historyPivot = useMemo(
    () =>
      pivotByWorker(
        historyRows.map((r) => ({ name: r.name, operation: r.test, laps: 1 }))
      ),
    [historyRows]
  )

  return (
    <Layout title="الإنتاجية">
      <div className="card mb-4 flex flex-wrap items-end gap-3">
        <div className="w-full sm:w-auto">
          <label className="label">الفني</label>
          <select className="input w-44" value={techFilter} onChange={(e) => setTechFilter(e.target.value)}>
            <option value="">كل الفنيين</option>
            {techs.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full sm:w-auto">
          <label className="label">اليوم</label>
          <select className="input w-44" value={day} onChange={(e) => setDay(e.target.value)}>
            <option value="">كل الأيام</option>
            {days.map((d) => (
              <option key={d} value={d}>
                {formatDate(d)}
              </option>
            ))}
          </select>
        </div>
        <div className="w-full flex-1 sm:w-auto">
          <label className="label">بحث شامل</label>
          <input
            className="input"
            placeholder="ابحث بالفني أو السيريال أو نوع الفحص…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="text-xs text-slate-500 pb-2">المصدر: فحوصات أداة الفحص</div>
      </div>

      <div className="card">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-bold text-lg">إنتاجية الفنيين</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {loading
                ? 'جاري التحميل…'
                : `${formatNumber(totalChecks)} لاب مفحوص — من فحوصات أداة الفحص`}
            </p>
          </div>
          <button onClick={exportSummary} disabled={!summary.length} className="btn-ghost !py-1.5 text-sm">
            تصدير Excel
          </button>
        </div>

        <div className="table-wrap">
          <table className="table table-cards">
            <thead>
              <tr>
                {pivot.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {pivot.rows.length === 0 && (
                <tr>
                  <td colSpan={pivot.headers.length || 3} className="text-center text-slate-400 py-6">
                    {loading ? 'جاري التحميل…' : 'مفيش فحوصات في الفلتر الحالي'}
                  </td>
                </tr>
              )}
              {pivot.rows.map((row, i) => (
                <tr key={row[0] ?? i}>
                  {row.map((cell, j) => (
                    <td key={j} data-label={pivot.headers[j]}>
                      {typeof cell === 'number' ? formatNumber(cell) : cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card mt-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-bold text-lg">تفصيل الفحوصات</h2>
          <button onClick={exportDetails} disabled={!rows.length} className="btn-ghost !py-1.5 text-sm">
            تصدير Excel
          </button>
        </div>
        <div className="table-wrap">
          <table className="table table-cards">
            <thead>
              <tr>
                <th>الفني</th>
                <th>التاريخ</th>
                <th>السيريال</th>
                <th>نوع الفحص</th>
                <th>الدرجة</th>
                <th>التقرير</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} className="text-center text-slate-400 py-6">
                    {loading ? 'جاري التحميل…' : 'مفيش فحوصات لسه'}
                  </td>
                </tr>
              )}
              {[...rows]
                .sort((a, b) => String(b.date).localeCompare(String(a.date)))
                .map((r, i) => (
                  <tr key={`${r.serial}-${i}`}>
                    <td data-label="الفني">{r.name}</td>
                    <td data-label="التاريخ">{formatDate(r.date)}</td>
                    <td data-label="السيريال" dir="ltr" className="text-left font-mono text-sm">{r.serial}</td>
                    <td data-label="نوع الفحص">{r.test}</td>
                    <td data-label="الدرجة">{r.score != null ? `${r.score} · ${r.grade ?? ''}` : '—'}</td>
                    <td data-label="التقرير">
                      {r.report_url ? (
                        <a className="text-blue-700 underline" href={r.report_url} target="_blank" rel="noreferrer">
                          افتح
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      </div>

      <details className="card mt-4">
        <summary className="cursor-pointer font-bold text-lg">
          سجل تاريخي — إدخالات الإنتاج القديمة (مش مصدر العد)
        </summary>
        <p className="text-xs text-slate-500 mt-2">
          دي الإدخالات اللي اتسجلت قبل أداة الفحص. بتتعرض هنا للسجل بس، ومش بتتحسب في الإنتاجية فوق.
        </p>

        <div className="mt-3">
          <h3 className="font-bold mb-2">إجمالي الإدخالات القديمة</h3>
          <div className="table-wrap">
            <table className="table table-cards">
              <thead>
                <tr>
                  {historyPivot.headers.map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {historyPivot.rows.length === 0 && (
                  <tr>
                    <td colSpan={historyPivot.headers.length || 3} className="text-center text-slate-400 py-6">
                      مفيش إدخالات قديمة
                    </td>
                  </tr>
                )}
                {historyPivot.rows.map((row, i) => (
                  <tr key={row[0] ?? i}>
                    {row.map((cell, j) => (
                      <td key={j} data-label={historyPivot.headers[j]}>
                        {typeof cell === 'number' ? formatNumber(cell) : cell}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="mt-4">
          <h3 className="font-bold mb-2">تفصيل الإدخالات القديمة</h3>
          <div className="table-wrap">
            <table className="table table-cards">
              <thead>
                <tr>
                  <th>الاسم</th>
                  <th>التاريخ</th>
                  <th>نوع اللاب</th>
                  <th>نوع التست</th>
                  <th>السيريال</th>
                </tr>
              </thead>
              <tbody>
                {historyRows.length === 0 && (
                  <tr>
                    <td colSpan={5} className="text-center text-slate-400 py-6">
                      مفيش إدخالات قديمة
                    </td>
                  </tr>
                )}
                {historyRows.map((r, i) => (
                  <tr key={`${r.serial}-${i}`}>
                    <td data-label="الاسم">{r.name}</td>
                    <td data-label="التاريخ">{formatDate(r.date)}</td>
                    <td data-label="نوع اللاب">{r.laptop_type}</td>
                    <td data-label="نوع التست">{r.test}</td>
                    <td data-label="السيريال" dir="ltr" className="text-left font-mono text-sm">{r.serial}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </details>
    </Layout>
  )
}
