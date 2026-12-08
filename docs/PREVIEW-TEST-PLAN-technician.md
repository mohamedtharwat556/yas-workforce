# خطة اختبار دور الفني على المعاينة (yas-workforce-preview.vercel.app)

## المُنفَّذ بالفعل
- phase25 مطبقة على القاعدة المشتركة (athrkhwohpjixocygnlb): CHECK يقبل technician، عمودين nullable (technician_id، retest_serial_id)، سياسة قراءة للفني، trigger إشعار للمشرفين.
- /technician + لوجين باسم مستخدم قصير + عمود «آخر فحص» في EntryDetails + اسم الفني إجباري في أداة الفحص.

## خطوات الاختبار لكل حساب فني
1. إنشاء الحساب: `email=<user>@yas.local`، بروفايل role=technician/status=active، full_name = اسم الفني الحقيقي.
2. دخول من /login باسم المستخدم فقط (من غير @) → لازم يفتح /technician.
3. صفحة /technician: عدّاد (عدد الفحوصات، متوسط الدرجة، آخر فحص) + جدول فحوصاته فقط.
4. فحص جديد من أداة الفحص بلينك ياس → لازم يظهر في /technician وفي /checks، ويتولّد إشعار للمشرفين.
5. عزل البيانات: حساب فني تاني مايشوفش فحوصات الأول (السياسة + الفلترة).
6. المشرف: /checks يشوف كل الفحوصات + إشعارات لحظة الوصول.
7. تنظيف: مسح الحساب + بروفايله + أي فحص تجربة + أي إشعار type=laptop_check، والتأكد من الأرقام الأساسية.

## الأرقام الأساسية (baseline)
laptop_checks 0 · notifications 10 · profiles 2 · auth users 2 · production_entries 2 · laptops 8 · employees 18 · lap_serials 3 · جداول public 16.

## لسه محتاج قرار
- تعريف «الدفعة» لصفحة تقرير الدفعة (يوم + فني؟ batch_id صريح؟) — و«ساعة الوصول» تحتاج ربط الفحص بالإدخال/الطلب.
- اللينك الموقّع لهوية الفني (بدل الاسم من المتصفح) وتملية technician_id تلقائي.
- تغيير fn_worker_send_retest / fn_worker_retest_queue (مؤجل بأمر).
