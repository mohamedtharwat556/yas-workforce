-- phase26: لوحة التوزيع + دورة العمل (إضافي بالكامل)
alter table public.lap_serials add column if not exists distribution_state text;
alter table public.lap_serials add column if not exists maintenance_specialty text;
alter table public.lap_serials add column if not exists in_maintenance boolean not null default false;
alter table public.lap_serials add column if not exists current_technician_id uuid references public.profiles(id);
alter table public.lap_serials add column if not exists productive boolean not null default false;
alter table public.lap_serials add column if not exists productive_at timestamptz;
alter table public.lap_serials add column if not exists productive_by uuid references public.profiles(id);

create table if not exists public.lap_events (
  id uuid primary key default gen_random_uuid(),
  serial_id uuid references public.lap_serials(id) on delete cascade,
  serial text,
  from_state text,
  to_state text,
  action text,
  actor_id uuid,
  actor_role text,
  actor_name text,
  note text,
  created_at timestamptz not null default now()
);
create index if not exists lap_events_serial_idx on public.lap_events(serial_id, created_at desc);
alter table public.lap_events enable row level security;
drop policy if exists lap_events_select_supervisor on public.lap_events;
create policy lap_events_select_supervisor on public.lap_events for select to authenticated
  using (coalesce(public.current_role(),'') = 'supervisor');
grant select on public.lap_events to authenticated;

create or replace function public.fn_lap_log(p_serial public.lap_serials, p_action text, p_from text, p_to text, p_note text default null)
returns void language plpgsql security definer set search_path=public as $$
declare v_role text := coalesce(public.current_role(),''); v_name text;
begin
  select full_name into v_name from public.profiles where id = auth.uid();
  insert into public.lap_events(serial_id,serial,from_state,to_state,action,actor_id,actor_role,actor_name,note)
  values (p_serial.id, p_serial.serial, p_from, p_to, p_action, auth.uid(), v_role, v_name, p_note);
end $$;

-- المشرف يوزّع على تخصص صيانة
create or replace function public.fn_assign_maintenance(p_serial_id uuid, p_specialty text)
returns public.lap_serials language plpgsql security definer set search_path=public as $$
declare v public.lap_serials; v_before jsonb; v_from text; v_uid uuid;
begin
  if coalesce(public.current_role(),'') <> 'supervisor' then raise exception 'التوزيع للمشرف بس'; end if;
  if p_specialty not in ('بطارية','لابات','شاشات','كسور','رش لابات') then raise exception 'تخصص غير معروف'; end if;
  select * into v from public.lap_serials where id=p_serial_id for update;
  if not found then raise exception 'اللاب غير موجود'; end if;
  v_before := to_jsonb(v); v_from := coalesce(v.distribution_state,'with_technician');
  update public.lap_serials
     set distribution_state='in_maintenance', in_maintenance=true, maintenance_specialty=p_specialty,
         maintenance_status='assigned', stage_code='maintenance', productive=false
   where id=p_serial_id returning * into v;
  perform public.fn_lap_log(v,'to_maintenance',v_from,'in_maintenance','تخصص: '||p_specialty);
  for v_uid in select id from public.profiles where role='maintenance' and status='active' and specialty=p_specialty loop
    insert into public.notifications(user_id,type,title,body)
    values (v_uid,'lap_maintenance_assigned','لاب جديد للصيانة','السيريال: '||v.serial||' — تخصص: '||p_specialty);
  end loop;
  perform public.fn_audit('assign_maintenance','lap_serials',p_serial_id,v_before,to_jsonb(v));
  return v;
end $$;

-- الصيانة خلصت → ترجع للمشرف (مش للتست)
create or replace function public.fn_maintenance_done(p_serial_id uuid)
returns public.lap_serials language plpgsql security definer set search_path=public as $$
declare v public.lap_serials; v_before jsonb; v_from text; v_uid uuid;
begin
  if coalesce(public.current_role(),'') <> 'maintenance' then raise exception 'الإجراء ده لمسؤول الصيانة بس'; end if;
  select * into v from public.lap_serials where id=p_serial_id for update;
  if not found then raise exception 'اللاب غير موجود'; end if;
  v_before := to_jsonb(v); v_from := coalesce(v.distribution_state,'in_maintenance');
  update public.lap_serials
     set maintenance_status='returned_to_supervisor', maintenance_done_at=now(), maintenance_done_by=auth.uid(),
         in_maintenance=false, distribution_state='maintenance_queue', stage_code='supervisor'
   where id=p_serial_id returning * into v;
  perform public.fn_lap_log(v,'from_maintenance',v_from,'maintenance_queue',coalesce(v.maintenance_specialty,''));
  for v_uid in select id from public.profiles where role='supervisor' and status='active' loop
    insert into public.notifications(user_id,type,title,body)
    values (v_uid,'maintenance_done','لاب خلص صيانة ورجع للمشرف','السيريال: '||v.serial||' — تخصص: '||coalesce(v.maintenance_specialty,'-'));
  end loop;
  perform public.fn_audit('maintenance_done','lap_serials',p_serial_id,v_before,to_jsonb(v));
  return v;
end $$;

-- المشرف: إنتاجية (اللاب خلص تمامًا)
create or replace function public.fn_mark_productive(p_serial_id uuid)
returns public.lap_serials language plpgsql security definer set search_path=public as $$
declare v public.lap_serials; v_before jsonb; v_from text;
begin
  if coalesce(public.current_role(),'') <> 'supervisor' then raise exception 'الإجراء ده للمشرف بس'; end if;
  select * into v from public.lap_serials where id=p_serial_id for update;
  if not found then raise exception 'اللاب غير موجود'; end if;
  v_before := to_jsonb(v); v_from := coalesce(v.distribution_state,'with_technician');
  update public.lap_serials
     set productive=true, productive_at=now(), productive_by=auth.uid(),
         distribution_state='done', in_maintenance=false, maintenance_specialty=null
   where id=p_serial_id returning * into v;
  perform public.fn_lap_log(v,'to_productivity',v_from,'done',null);
  if v.current_technician_id is not null then
    insert into public.notifications(user_id,type,title,body)
    values (v.current_technician_id,'lap_productive','لاب اتأكد كإنتاجية','السيريال: '||v.serial||' — اتحسب في إنتاجيتك');
  end if;
  perform public.fn_audit('mark_productive','lap_serials',p_serial_id,v_before,to_jsonb(v));
  return v;
end $$;

-- المشرف يرجّع اللاب لفني معيّن
create or replace function public.fn_send_to_technician(p_serial_id uuid, p_technician_id uuid)
returns public.lap_serials language plpgsql security definer set search_path=public as $$
declare v public.lap_serials; v_before jsonb; v_from text;
begin
  if coalesce(public.current_role(),'') <> 'supervisor' then raise exception 'الإجراء ده للمشرف بس'; end if;
  select * into v from public.lap_serials where id=p_serial_id for update;
  if not found then raise exception 'اللاب غير موجود'; end if;
  v_before := to_jsonb(v); v_from := coalesce(v.distribution_state,'maintenance_queue');
  update public.lap_serials
     set current_technician_id=p_technician_id, distribution_state='with_technician',
         in_maintenance=false, maintenance_specialty=null, maintenance_status=null, productive=false
   where id=p_serial_id returning * into v;
  perform public.fn_lap_log(v,'to_technician',v_from,'with_technician',null);
  insert into public.notifications(user_id,type,title,body)
  values (p_technician_id,'lap_assigned','لاب رجع لك للتست','السيريال: '||v.serial);
  perform public.fn_audit('send_to_technician','lap_serials',p_serial_id,v_before,to_jsonb(v));
  return v;
end $$;

-- لما فحص جديد يتسجل: اللاب يبقى «عند الفني» بانتظار قرار المشرف
create or replace function public.fn_check_sets_state() returns trigger language plpgsql security definer set search_path=public as $$
declare v public.lap_serials; v_from text;
begin
  select * into v from public.lap_serials where serial=new.serial for update;
  if not found then return new; end if;
  v_from := coalesce(v.distribution_state,'new');
  update public.lap_serials set distribution_state='with_technician', current_technician_id=coalesce(new.technician_id,v.current_technician_id), productive=false, in_maintenance=false
   where id=v.id;
  insert into public.lap_events(serial_id,serial,from_state,to_state,action,actor_id,actor_role,actor_name,note)
  values (v.id,v.serial,v_from,'with_technician','check_done',new.technician_id,'technician',new.technician,'فحص جديد');
  return new;
end $$;
drop trigger if exists trg_check_sets_state on public.laptop_checks;
create trigger trg_check_sets_state after insert on public.laptop_checks for each row execute function public.fn_check_sets_state();

grant execute on function public.fn_assign_maintenance(uuid,text) to authenticated;
grant execute on function public.fn_mark_productive(uuid) to authenticated;
grant execute on function public.fn_send_to_technician(uuid,uuid) to authenticated;
grant execute on function public.fn_maintenance_done(uuid) to authenticated;
