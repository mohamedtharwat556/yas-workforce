-- Fix (2): a non-supervisor must not change their own specialty (or role/status) through the API.
-- RLS can only check the NEW row, so this needs a BEFORE UPDATE trigger that compares OLD and NEW.
create or replace function public.fn_guard_profile_fields()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_role text := coalesce(public."current_role"(), '');
begin
  if v_role = 'supervisor' then
    return new;
  end if;
  if new.role is distinct from old.role then
    raise exception 'تغيير الدور للمشرف فقط';
  end if;
  if new.status is distinct from old.status then
    raise exception 'تغيير حالة الحساب للمشرف فقط';
  end if;
  if new.specialty is distinct from old.specialty then
    raise exception 'تغيير التخصص للمشرف فقط';
  end if;
  if new.supervisor_id is distinct from old.supervisor_id then
    raise exception 'تغيير المشرف المسؤول للمشرف فقط';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_profile_fields on public.profiles;
create trigger trg_guard_profile_fields
  before update on public.profiles
  for each row execute function public.fn_guard_profile_fields();
