-- مزامنة تلقائية: كل لاب مسجّل في laptops له صف في lap_serials، وأي لاب جديد يتضاف تلقائيًا.
-- كده قايمة الفني (اللي بتقرأ من lap_serials) بتشمل كل لابات ياس، من غير أي خطوة يدوية.

-- الصفوف المتزامنة مش مربوطة بإدخال إنتاج، فـ entry_id بيبقى null
alter table public.lap_serials alter column entry_id drop not null;

create or replace function public.fn_sync_laptop_serial() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if new.serial is null or length(btrim(new.serial)) = 0 then
    return new;
  end if;
  if not exists (select 1 from public.lap_serials where serial = new.serial) then
    insert into public.lap_serials (serial, direction, entry_id)
    values (btrim(new.serial), 'out', null);
  end if;
  return new;
end $$;

drop trigger if exists trg_sync_laptop_serial on public.laptops;
create trigger trg_sync_laptop_serial
  after insert or update of serial on public.laptops
  for each row execute function public.fn_sync_laptop_serial();

-- زرع اللابات الموجودة حاليًا
insert into public.lap_serials (serial, direction)
select btrim(l.serial), 'out'
from public.laptops l
where l.serial is not null
  and length(btrim(l.serial)) > 0
  and not exists (select 1 from public.lap_serials s where s.serial = btrim(l.serial));

-- للتراجع:
-- drop trigger if exists trg_sync_laptop_serial on public.laptops;
-- drop function if exists public.fn_sync_laptop_serial();
