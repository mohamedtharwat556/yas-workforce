import { Link } from 'react-router-dom'
import Layout from '../components/Layout'

// لوحة المشرف: الإنتاجية والتوزيع بقوا من مسار أداة الفحص + لوحة التوزيع.
// الفورم اليدوي (تسجيل إنتاج) والتبويبات القديمة اتشالوا بقرار من ثروت.
export default function SupervisorDashboard() {
  return (
    <Layout title="لوحة المشرف">
      <div className="max-w-4xl mx-auto p-4 md:p-6" dir="rtl">
        <h1 className="text-xl font-bold text-slate-800 mb-1">لوحة المشرف</h1>
        <p className="text-sm text-slate-500 mb-4">الإنتاجية بتتسجل تلقائي من أداة الفحص.</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link to="/supervisor/distribution" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">لوحة التوزيع</p>
            <p className="text-xs text-slate-500 mt-1">وارد من التست ووارد من الصيانة: صيانة بالتخصص أو إنتاجية.</p>
          </Link>
          <Link to="/checks" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">فحوصات اللابات</p>
            <p className="text-xs text-slate-500 mt-1">كل الفحوصات الواردة من أداة الفحص.</p>
          </Link>
          <Link to="/batches" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">تقرير الدفعة</p>
            <p className="text-xs text-slate-500 mt-1">دفعات كل فني مع آخر خطوة لكل لاب.</p>
          </Link>
          <Link to="/supervisor/technicians" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">إدارة الفنيين</p>
            <p className="text-xs text-slate-500 mt-1">إضافة فني، تعديل الاسم والتخصص، إيقاف وتشغيل الحساب.</p>
          </Link>
          <Link to="/supervisor/laptops" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">اللابات</p>
            <p className="text-xs text-slate-500 mt-1">تسجيل لاب بسيريال ونوع، ومتزامن مع أداة الفحص.</p>
          </Link>
          <Link to="/supervisor/shift" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">إغلاق الوردية</p>
            <p className="text-xs text-slate-500 mt-1">فحوصات النهاردة، المعلّق على أجهزة الفنيين، والراجع من صيانة.</p>
          </Link>
          <Link to="/audit" className="rounded-xl bg-white border border-slate-200 p-5 hover:border-blue-400">
            <p className="font-bold text-slate-800">سجل الأوديت</p>
            <p className="text-xs text-slate-500 mt-1">كل خطوة: مين عملها ووقتها.</p>
          </Link>
        </div>
      </div>
    </Layout>
  )
}
