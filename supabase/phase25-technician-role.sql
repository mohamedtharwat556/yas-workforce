-- ============================================================
-- YAS Workforce — المرحلة 25: دور الفني (technician) + إشعار المشرفين + ربط إعادة الاختبار
--
-- كل التغييرات إضافية: مافيش حذف ولا تعديل لبيانات موجودة.
-- آمن للتشغيل أكثر من مرة (idempotent) — ما عدا إعادة إنشاء الـCHECK والـtrigger.
-- شغّله في: Supabase Dashboard -> SQL Editor (أو Management API)
-- ============================================================

-- 1) دور جديد: technician (إضافة قيمة للـCHECK، مش استبدال)
alter table public.profiles drop constraint if exists profiles_role_check;
alter table public.profiles
  add constraint profiles_role_check
  check (role = any (array['supervisor','accountant','technician']));

-- 2) ربط الفحص بالحساب وبطلب إعادة الاختبار
alter table public.laptop_checks add column if not exists technician_id uuid references public.profiles(id) on delete set null;
alter table public.laptop_checks add column if not exists retest_serial_id uuid references public.lap_serials(id) on delete set null;

-- 3) الفني يقرا فحوصاته هو بس (المشرف/الحسابات زي ما هما)
drop policy if exists laptop_checks_select_technician on public.laptop_checks;
create policy laptop_checks_select_technician on public.laptop_checks
  for select using (public.current_role() = 'technician' and technician_id = auth.uid());

-- 4) إشعار كل حسابات المشرفين عند وصول فحص جديد
create or replace function public.fn_notify_supervisors_on_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  perform public.fn_notify_role(
    'supervisor',
    'laptop_check',
    'فحص جديد من أداة الفحص',
    'السيريال: ' || coalesce(new.serial,'-')
      || ' — ' || coalesce(new.score::text,'?') || ' · ' || coalesce(new.grade,'-')
      || ' — الفني: ' || coalesce(new.technician,'-')
      || ' — وقت الإرسال: ' || to_char(coalesce(new.checked_at, now()), 'YYYY-MM-DD HH24:MI'),
    null
  );
  return new;
end;
$$;

drop trigger if exists trg_notify_supervisors_on_check on public.laptop_checks;
create trigger trg_notify_supervisors_on_check
  after insert on public.laptop_checks
  for each row execute function public.fn_notify_supervisors_on_check();

-- 5) قفل طلب إعادة الاختبار لما الفحص الجديد يوصل
create or replace function public.fn_close_retest_on_check()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_serial public.lap_serials;
begin
  if new.retest_serial_id is null then return new; end if;
  select * into v_serial from public.lap_serials where id = new.retest_serial_id for update;
  if not found then return new; end if;
  update public.lap_serials
     set stage_code = null,
         maintenance_status = null,
         maintenance_done_at = null,
         maintenance_done_by = null
   where id = new.retest_serial_id;
  update public.production_entries
     set status = 'submitted', submitted_at = now(),
         reviewed_by = null, reviewed_at = null,
         return_reason = null, returned_by = null, returned_at = null
   where id = v_serial.entry_id;
  perform public.fn_audit('retest_closed_by_check', 'lap_serials', new.retest_serial_id, to_jsonb(v_serial), null);
  return new;
end;
$$;

drop trigger if exists trg_close_retest_on_check on public.laptop_checks;
create trigger trg_close_retest_on_check
  after insert on public.laptop_checks
  for each row execute function public.fn_close_retest_on_check();

-- ============================================================
-- rollback (لو احتاجنا نرجع بالظبط)
-- ============================================================
-- drop trigger if exists trg_close_retest_on_check on public.laptop_checks;
-- drop trigger if exists trg_notify_supervisors_on_check on public.laptop_checks;
-- drop function if exists public.fn_close_retest_on_check();
-- drop function if exists public.fn_notify_supervisors_on_check();
-- drop policy if exists laptop_checks_select_technician on public.laptop_checks;
-- alter table public.laptop_checks drop column if exists retest_serial_id;
-- alter table public.laptop_checks drop column if exists technician_id;
-- alter table public.profiles drop constraint if exists profiles_role_check;
-- alter table public.profiles add constraint profiles_role_check check (role = any (array['supervisor','accountant']));
