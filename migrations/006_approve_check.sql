-- اعتماد فحص لاب: عمودين إضافة بس + دالة للمشرف
-- مفيش أي مسح أو تعديل لبيانات موجودة.

alter table public.laptop_checks
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references public.profiles(id) on delete set null;

create or replace function public.approve_check(p_serial text)
returns table (serial text, approved_at timestamptz, approved_by uuid)
language plpgsql
security definer
set search_path to 'public', 'auth'
as $$
declare
  v_role text := coalesce(public."current_role"(), '');
  v_uid  uuid := auth.uid();
  v_id   uuid;
  v_at   timestamptz;
begin
  if v_role <> 'supervisor' then
    raise exception 'اعتماد الفحص متاح للمشرف بس';
  end if;

  select c.id, c.approved_at into v_id, v_at
  from public.laptop_checks c
  where c.serial = p_serial;

  if v_id is null then
    raise exception 'مفيش فحص بالسيريال %', p_serial;
  end if;

  if v_at is not null then
    raise exception 'الفحص ده معتمد بالفعل';
  end if;

  update public.laptop_checks
     set approved_at = now(), approved_by = v_uid, updated_at = now()
   where id = v_id;

  return query
    select c.serial, c.approved_at, c.approved_by
    from public.laptop_checks c where c.id = v_id;
end $$;

revoke all on function public.approve_check(text) from public;
grant execute on function public.approve_check(text) to authenticated;
