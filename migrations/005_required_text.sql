-- 2) empty required text: refuse a blank serial, operation name, stage code/name, employee name, with an Arabic message
create or replace function public.fn_guard_required_text()
returns trigger
language plpgsql
as $$
declare i int; col text; label text; v text;
begin
  if tg_nargs = 0 then return new; end if;
  for i in 0..((tg_nargs/2)-1) loop
    col := tg_argv[i*2];
    label := tg_argv[i*2+1];
    execute format('select ($1).%I::text', col) into v using new;
    if v is null or btrim(v) = '' then
      raise exception 'الحقل «%» مطلوب ومينفعش يبقى فاضي', label;
    end if;
  end loop;
  return new;
end $$;

drop trigger if exists trg_required_laptops on public.laptops;
create trigger trg_required_laptops before insert or update on public.laptops
  for each row execute function public.fn_guard_required_text('serial','السيريال');

drop trigger if exists trg_required_lap_serials on public.lap_serials;
create trigger trg_required_lap_serials before insert or update on public.lap_serials
  for each row execute function public.fn_guard_required_text('serial','السيريال');

drop trigger if exists trg_required_operations on public.operations;
create trigger trg_required_operations before insert or update on public.operations
  for each row execute function public.fn_guard_required_text('name_ar','اسم العملية بالعربي','name_en','اسم العملية بالإنجليزي');

drop trigger if exists trg_required_stages on public.stages;
create trigger trg_required_stages before insert or update on public.stages
  for each row execute function public.fn_guard_required_text('code','كود المرحلة','name_ar','اسم المرحلة');

drop trigger if exists trg_required_employees on public.employees;
create trigger trg_required_employees before insert or update on public.employees
  for each row execute function public.fn_guard_required_text('full_name','اسم الموظف');
