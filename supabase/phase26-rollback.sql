drop trigger if exists trg_check_sets_state on public.laptop_checks;
drop function if exists public.fn_check_sets_state();
drop function if exists public.fn_send_to_technician(uuid,uuid);
drop function if exists public.fn_mark_productive(uuid);
drop function if exists public.fn_assign_maintenance(uuid,text);
drop function if exists public.fn_lap_log(public.lap_serials,text,text,text,text);
drop table if exists public.lap_events;
alter table public.lap_serials drop column if exists distribution_state, drop column if exists maintenance_specialty,
  drop column if exists in_maintenance, drop column if exists current_technician_id, drop column if exists productive,
  drop column if exists productive_at, drop column if exists productive_by;
