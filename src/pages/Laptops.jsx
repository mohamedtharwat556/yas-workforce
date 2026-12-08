import { useEffect, useMemo, useState } from 'react'
import Layout from '../components/Layout'
import { supabase } from '../lib/supabase'
import { formatDate } from '../lib/dates'
import QRCode from 'qrcode'

// تسجيل اللابات (مشرف): سيريال + نوع، وبيتزامن تلقائي مع lap_serials (ترجر في الداتابيز)
const TYPES = ['Dell', 'Lenovo', 'HP', 'Sony', 'Toshiba', 'Acer', 'Asus', 'Apple', 'أخرى']
const SERIAL_RE = /^[A-Za-z0-9\u0600-\u06FF][A-Za-z0-9\u0600-\u06FF ._\/-]{0,119}$/

function serialError(s) {
  const v = String(s || '').trim()
  if (!v) return 'اكتب السيريال.'
  if (/[,،]/.test(v)) return 'السيريال فيه فاصلة (,) — أداة الفحص بترفض الفاصلة، اكتبه من غيرها.'
  if (!SERIAL_RE.test(v)) return 'السيريال فيه حرف مش مسموح. المسموح: حروف عربي/إنجليزي وأرقام ومسافة و . _ / -'
  return null
}

export default function Laptops() {
  const [rows, setRows] = useState([])
  const [serials, setSerials] = useState({})
  const [loading, setLoading] = useState(true)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(null)
  const [form, setForm] = useState({ serial: '', laptop_type: '' })
  const [edit, setEdit] = useState(null)
  const [labels, setLabels] = useState(null)
  const [labelUrls, setLabelUrls] = useState({})

  // ملصقات QR: كل ملصق فيه QR للسيريال + اسم الجهاز، ويتطبع على ورق لاصق
  async function openLabels(list) {
    const urls = {}
    for (const l of list) {
      try {
        urls[l.serial] = await QRCode.toDataURL(String(l.serial), { margin: 1, width: 320, errorCorrectionLevel: 'M' })
      } catch (e) { /* skip */ }
    }
    setLabelUrls(urls)
    setLabels(list)
  }

  async function load() {
    setLoading(true)
    const [{ data: l, error }, { data: s }] = await Promise.all([
      supabase.from('laptops').select('id, serial, laptop_type, current_status, current_stage, created_at').order('created_at', { ascending: false }).limit(500),
      supabase.from('lap_serials').select('serial, laptop_type, productive, in_maintenance, distribution_state, retest_specialty').limit(1000),
    ])
    if (error) setMsg({ type: 'error', text: error.message })
    setRows(l ?? [])
    setSerials(Object.fromEntries((s ?? []).map((r) => [r.serial, r])))
    setLoading(false)
  }

  useEffect(() => { load() }, [])

  async function add(e) {
    e.preventDefault()
    setMsg(null)
    const ser = form.serial.trim()
    const err = serialError(ser)
    if (err) return setMsg({ type: 'error', text: err })
    setBusy('add')
    const { error } = await supabase.from('laptops').insert({
      serial: ser,
      laptop_type: form.laptop_type || null,
      current_status: 'in_progress',
      current_stage: 'test',
    })
    setBusy(null)
    if (error) {
      return setMsg({ type: 'error', text: error.code === '23505' ? 'السيريال ده متسجل قبل كده.' : error.message })
    }
    setMsg({ type: 'ok', text: 'تم — اللاب ' + ser + ' اتسجل واتزامن مع قائمة الأداة.' })
    setForm({ serial: '', laptop_type: '' })
    load()
  }

  async function saveEdit() {
    const ser = String(edit.serial || '').trim()
    const err = serialError(ser)
    if (err) return setMsg({ type: 'error', text: err })
    setBusy(edit.id)
    setMsg(null)
    const { error } = await supabase.from('laptops').update({ serial: ser, laptop_type: edit.laptop_type || null }).eq('id', edit.id)
    setBusy(null)
    if (error) {
      return setMsg({ type: 'error', text: error.code === '23505' ? 'فيه لاب تاني بنفس السيريال.' : error.message })
    }
    setMsg({ type: 'ok', text: 'تم التعديل — قائمة الأداة اتحدّثت.' })
    setEdit(null)
    load()
  }

  const stats = useMemo(() => {
    const list = Object.values(serials)
    return { all: rows.length, tool: list.length, productive: list.filter((r) => r.productive).length }
  }, [rows, serials])

  return (
    <Layout title="اللابات">
      <div className="max-w-5xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">اللابات المسجّلة</h1>
        <p className="text-sm text-slate-500 mb-4">
          سجّل لاب بسيرياله ونوعه. بيتزامن تلقائي مع قائمة السيريالات اللي أداة الفحص بتقبلها — من غير خطوة زيادة.
        </p>

        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-xs text-slate-400">لابات مسجّلة</p>
            <p className="text-xl font-bold text-slate-800">{stats.all}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-xs text-slate-400">مقبولة في الأداة</p>
            <p className="text-xl font-bold text-slate-800">{stats.tool}</p>
          </div>
          <div className="rounded-xl bg-white border border-slate-200 p-3">
            <p className="text-xs text-slate-400">اتأكدت إنتاجية</p>
            <p className="text-xl font-bold text-emerald-700">{stats.productive}</p>
          </div>
        </div>

        {msg && (
          <p className={'rounded-lg text-sm p-3 mb-4 ' + (msg.type === 'error' ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-emerald-700')}>
            {msg.text}
          </p>
        )}

        <form onSubmit={add} className="rounded-xl bg-white border border-slate-200 p-4 mb-5 grid grid-cols-1 sm:grid-cols-3 gap-3 items-end">
          <div className="sm:col-span-2">
            <label className="text-xs text-slate-500">السيريال</label>
            <input value={form.serial} onChange={(e) => setForm({ ...form, serial: e.target.value })} dir="ltr"
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm font-mono" placeholder="مثال: y27-221" required />
          </div>
          <div>
            <label className="text-xs text-slate-500">النوع</label>
            <input list="laptop-types" value={form.laptop_type} onChange={(e) => setForm({ ...form, laptop_type: e.target.value })} dir="ltr"
              className="mt-1 w-full border border-slate-300 rounded-lg px-3 py-2 text-sm" placeholder="Dell / Lenovo …" />
            <datalist id="laptop-types">
              {TYPES.map((t) => <option key={t} value={t} />)}
            </datalist>
          </div>
          <div className="sm:col-span-3">
            <button type="submit" disabled={busy === 'add'} className="btn-primary px-5 py-2 text-sm disabled:opacity-60">
              {busy === 'add' ? 'بيسجّل…' : 'تسجيل لاب'}
            </button>
          </div>
        </form>

        <div className="flex justify-end mb-2 print:hidden">
          <button onClick={() => openLabels(rows.map((r) => ({ serial: r.serial, type: r.laptop_type || '' })))}
            disabled={!rows.length} className="btn-outline px-4 py-2 text-xs disabled:opacity-50">
            طباعة ملصقات كل اللابات ({rows.length})
          </button>
        </div>

        {loading ? (
          <p className="text-sm text-slate-400">بيتحمّل…</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="p-3 text-right">السيريال</th>
                  <th className="p-3 text-right">النوع</th>
                  <th className="p-3 text-right">في الأداة</th>
                  <th className="p-3 text-right">الحالة</th>
                  <th className="p-3 text-right">اتسجل</th>
                  <th className="p-3 text-right">إجراء</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id} className="border-t border-slate-100">
                    <td className="p-3 font-mono" dir="ltr">
                      {edit?.id === r.id ? (
                        <input value={edit.serial} onChange={(e) => setEdit({ ...edit, serial: e.target.value })} dir="ltr"
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm font-mono w-40" />
                      ) : (
                        r.serial
                      )}
                    </td>
                    <td className="p-3 text-slate-600" dir="ltr">
                      {edit?.id === r.id ? (
                        <input list="laptop-types" value={edit.laptop_type || ''} onChange={(e) => setEdit({ ...edit, laptop_type: e.target.value })} dir="ltr"
                          className="border border-slate-300 rounded-lg px-2 py-1 text-sm w-28" />
                      ) : (
                        r.laptop_type || '—'
                      )}
                    </td>
                    <td className="p-3">
                      {serials[r.serial] ? (
                        <span className="text-xs font-bold text-emerald-700">مقبول</span>
                      ) : (
                        <span className="text-xs font-bold text-amber-700">مش متزامن</span>
                      )}
                    </td>
                    <td className="p-3 text-slate-600 text-xs">
                      {serials[r.serial]?.productive ? 'إنتاجية' : serials[r.serial]?.in_maintenance ? 'في الصيانة' : 'في التست'}
                    </td>
                    <td className="p-3 text-slate-500 text-xs">{r.created_at ? formatDate(r.created_at) : '—'}</td>
                    <td className="p-3">
                      {edit?.id === r.id ? (
                        <div className="flex gap-2">
                          <button onClick={saveEdit} disabled={busy === r.id} className="btn-primary px-3 py-1 text-xs">حفظ</button>
                          <button onClick={() => setEdit(null)} className="btn-outline px-3 py-1 text-xs">إلغاء</button>
                        </div>
                      ) : (
                        <div className="flex gap-2">
                          <button onClick={() => setEdit({ id: r.id, serial: r.serial, laptop_type: r.laptop_type || '' })}
                            className="btn-outline px-3 py-1 text-xs">تعديل</button>
                          <button onClick={() => openLabels([{ serial: r.serial, type: r.laptop_type || '' }])}
                            className="btn-outline px-3 py-1 text-xs">ملصق</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
                {!rows.length && (
                  <tr><td colSpan={6} className="p-6 text-center text-slate-500">مفيش لابات مسجّلة.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {labels && (
        <div id="labelOverlay" className="fixed inset-0 z-50 overflow-auto bg-black/50 p-4">
          <div className="mx-auto max-w-4xl">
            <div className="mb-3 flex items-center justify-between print:hidden">
              <h2 className="text-base font-bold text-white">ملصقات QR — {labels.length}</h2>
              <div className="flex gap-2">
                <button onClick={() => window.print()} className="btn-primary px-4 py-2 text-xs">طباعة</button>
                <button onClick={() => setLabels(null)} className="btn-outline px-4 py-2 text-xs">إغلاق</button>
              </div>
            </div>
            <div id="labelSheet" className="grid grid-cols-2 gap-2 rounded-xl bg-white p-3 sm:grid-cols-3">
              {labels.map((l, i) => (
                <div key={(l.serial || '') + i} className="flex items-center gap-2 rounded-lg border border-slate-300 p-2"
                  style={{ breakInside: 'avoid' }}>
                  {labelUrls[l.serial]
                    ? <img src={labelUrls[l.serial]} alt={l.serial} style={{ width: 62, height: 62 }} />
                    : <div style={{ width: 62, height: 62 }} className="rounded bg-slate-100" />}
                  <div className="min-w-0">
                    <div className="text-[10px] text-slate-500">YAS — Laptop Service</div>
                    <div dir="ltr" className="truncate text-xs font-bold text-slate-800">{l.serial}</div>
                    <div dir="ltr" className="text-[10px] text-slate-500">{l.type || '—'}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </Layout>
  )
}
