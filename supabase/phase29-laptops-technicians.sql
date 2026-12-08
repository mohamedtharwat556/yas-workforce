-- phase29: نوع اللاب في جدول laptops + مزامنة السيريال (إضافة/تعديل الاسم) + طابور جهاز الفني
begin;

-- 1) نوع اللاب على مستوى اللاب نفسه (كان موجود في lap_serials بس)
alter table public.laptops add column if not exists laptop_type text;

-- 2) المزامنة: إضافة لاب جديد، تعديل السيريال، تعديل النوع
create or replace function public.fn_sync_laptop_serial()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  -- تعديل السيريال: ننقل صف الـ lap_serials معاه
  if tg_op = 'UPDATE' and new.serial is distinct from old.serial
     and new.serial is not null and length(btrim(new.serial)) > 0 then
    if not exists (select 1 from public.lap_serials where serial = btrim(new.serial)) then
      update public.lap_serials set serial = btrim(new.serial) where serial = old.serial;
    end if;
  end if;

  if new.serial is null or length(btrim(new.serial)) = 0 then
    return new;
  end if;

  if not exists (select 1 from public.lap_serials where serial = btrim(new.serial)) then
    insert into public.lap_serials (serial, direction, entry_id, laptop_type)
    values (btrim(new.serial), 'out', null, new.laptop_type);
  elsif new.laptop_type is not null then
    update public.lap_serials set laptop_type = new.laptop_type
     where serial = btrim(new.serial) and laptop_type is distinct from new.laptop_type;
  end if;

  return new;
end $function$;

drop trigger if exists trg_sync_laptop_serial on public.laptops;
create trigger trg_sync_laptop_serial
after insert or update of serial, laptop_type on public.laptops
for each row execute function public.fn_sync_laptop_serial();

-- 3) طابور جهاز الفني: كام فحص معلّق على جهاز كل فني (بيحدّثه المتصفح كل ما الطابور يتغير)
create table if not exists public.technician_device_queue (
  technician_id uuid primary key references public.profiles(id) on delete cascade,
  technician_name text,
  queued integer not null default 0,
  last_seen timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.technician_device_queue enable row level security;

drop policy if exists tdq_select on public.technician_device_queue;
create policy tdq_select on public.technician_device_queue
  for select to public
  using (coalesce(public.current_role(), '') in ('supervisor','accountant') or technician_id = auth.uid());

-- 4) المشرف يقدر يوقف/يشغّل حساب فني من الشاشة (البروفايل) — التحديث مسموح أصلاً، مفيش تغيير
--    (profiles_update_self بتسمح للمشرف)

commit;
