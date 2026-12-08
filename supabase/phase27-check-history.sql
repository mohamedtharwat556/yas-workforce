-- سجل فحوصات append-only: كل إرسال = صف جديد، ومفيش كتابة فوق صفوف قديمة.
-- laptop_checks يفضل زي ما هو (آخر حالة لكل لاب) — ده السجل الكامل.
create table if not exists public.laptop_check_history (
  id               uuid primary key default gen_random_uuid(),
  serial           text not null,
  score            integer,
  grade            text,
  tested           integer,
  total            integer,
  verdict          text,
  technician       text,
  technician_id    uuid,
  report_url       text,
  checked_at       timestamptz not null,
  retest_specialty text,
  raw              jsonb,
  dedupe_key       text not null,
  created_at       timestamptz not null default now()
);

-- نفس الفحص لو اتبعت مرتين (نفس السيريال + نفس وقت الفحص) ميتسجلش مرتين
create unique index if not exists laptop_check_history_dedupe_key
  on public.laptop_check_history (dedupe_key);

create index if not exists laptop_check_history_checked_at_idx
  on public.laptop_check_history (checked_at desc);

create index if not exists laptop_check_history_serial_idx
  on public.laptop_check_history (serial);

alter table public.laptop_check_history enable row level security;

-- القراءة للمشرف والحسابات بس (زي laptop_checks)، والكتابة للـservice role بس
drop policy if exists laptop_check_history_select on public.laptop_check_history;
create policy laptop_check_history_select on public.laptop_check_history for select
  using ( public.current_role() in ('supervisor','accountant') );

grant select on public.laptop_check_history to authenticated;

-- زرع الصفوف الموجودة حاليًا في laptop_checks عشان مفيش تاريخ يضيع
insert into public.laptop_check_history
  (serial, score, grade, tested, total, verdict, technician, technician_id, report_url,
   checked_at, retest_specialty, raw, dedupe_key, created_at)
select c.serial, c.score, c.grade, c.tested, c.total, c.verdict, c.technician, c.technician_id,
       c.report_url, c.checked_at, c.retest_specialty, c.raw,
       c.serial || '|' || to_char(c.checked_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"'),
       c.created_at
from public.laptop_checks c
on conflict (dedupe_key) do nothing;

-- للتراجع:
-- drop policy if exists laptop_check_history_select on public.laptop_check_history;
-- drop table if exists public.laptop_check_history;
