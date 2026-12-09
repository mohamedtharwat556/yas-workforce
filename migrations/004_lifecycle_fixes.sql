-- 3) maintenance done: refuse a repeat, and move the laptop to the test stage like the supervisor path
create or replace function public.fn_maintenance_done(p_serial_id uuid)
returns public.lap_serials
language plpgsql security definer set search_path to 'public'
as $$
declare v public.lap_serials; v_before jsonb; v_from text; v_uid uuid; v_laptop_id uuid;
begin
  if coalesce(public.current_role(),'') <> 'maintenance' then raise exception 'الإجراء ده لمسؤول الصيانة بس'; end if;
  select * into v from public.lap_serials where id=p_serial_id for update;
  if not found then raise exception 'اللاب غير موجود'; end if;
  if v.maintenance_status = 'returned_to_worker' then
    raise exception 'الصيانة اتخلصت بالفعل واللاب رجع';
  end if;
  v_before := to_jsonb(v); v_from := coalesce(v.distribution_state,'in_maintenance');
  update public.lap_serials
     set maintenance_status='returned_to_worker', maintenance_done_at=now(), maintenance_done_by=auth.uid(),
         in_maintenance=false, distribution_state='maintenance_queue', stage_code='supervisor'
   where id=p_serial_id returning * into v;
  select id into v_laptop_id from public.laptops where serial = v.serial;
  if v_laptop_id is not null then
    update public.laptops set current_stage='test', current_status='in_progress', updated_at=now() where id=v_laptop_id;
  end if;
  perform public.fn_lap_log(v,'from_maintenance',v_from,'maintenance_queue',coalesce(v.maintenance_specialty,''));
  for v_uid in select id from public.profiles where role='supervisor' and status='active' loop
    insert into public.notifications(user_id,type,title,body)
    values (v_uid,'maintenance_done','لاب خلص صيانة ورجع للمشرف','السيريال: '||v.serial||' — تخصص: '||coalesce(v.maintenance_specialty,'-'));
  end loop;
  perform public.fn_audit('maintenance_done','lap_serials',p_serial_id,v_before,to_jsonb(v));
  return v;
end $$;

-- 5) a check arriving for a serial that is waiting for a retest records the specialty on the check row
create or replace function public.ingest_check(p_token text, p_payload jsonb)
returns uuid
language plpgsql security definer set search_path to 'public'
as $$
declare
  t record; new_id uuid; v_serial text; v_sid uuid; v_rspec text;
begin
  select * into t from public.check_tokens where token = p_token for update;
  if not found then raise exception 'invalid token' using errcode = '28000'; end if;
  if t.expires_at < now() then raise exception 'token expired' using errcode = '28000'; end if;
  if t.uses >= t.max_uses then raise exception 'token used up' using errcode = '28000'; end if;

  v_serial := nullif(trim(p_payload->>'serial'), '');
  if v_serial is null then raise exception 'serial required' using errcode = '22023'; end if;

  select id, retest_specialty into v_sid, v_rspec from public.lap_serials where serial = v_serial limit 1;

  insert into public.laptop_checks (serial, verdict, technician, checked_at, raw, score, grade, tested, total, report_url, retest_specialty, retest_serial_id)
  values (
    v_serial,
    coalesce(p_payload->>'verdict', 'pending'),
    nullif(p_payload->>'technician', ''),
    coalesce((p_payload->>'checked_at')::timestamptz, now()),
    p_payload,
    nullif(p_payload->>'score','')::int,
    nullif(p_payload->>'grade',''),
    nullif(p_payload->>'tested','')::int,
    nullif(p_payload->>'total','')::int,
    nullif(p_payload->>'report_url',''),
    v_rspec, v_sid
  )
  on conflict (serial) do update set
    prev_score = public.laptop_checks.score,
    prev_grade = public.laptop_checks.grade,
    verdict    = excluded.verdict,
    technician = coalesce(excluded.technician, public.laptop_checks.technician),
    checked_at = excluded.checked_at,
    raw        = excluded.raw,
    score      = coalesce(excluded.score, public.laptop_checks.score),
    grade      = coalesce(excluded.grade, public.laptop_checks.grade),
    tested     = coalesce(excluded.tested, public.laptop_checks.tested),
    total      = coalesce(excluded.total, public.laptop_checks.total),
    report_url = coalesce(excluded.report_url, public.laptop_checks.report_url),
    retest_specialty = coalesce(excluded.retest_specialty, public.laptop_checks.retest_specialty),
    retest_serial_id = coalesce(excluded.retest_serial_id, public.laptop_checks.retest_serial_id),
    updated_at = now()
  returning id into new_id;

  update public.check_tokens set uses = uses + 1 where token = p_token;
  return new_id;
end $$;

-- 6) no zero-quantity entries, no exact duplicate entry for the same worker, operation and day
alter table public.production_entries drop constraint if exists production_entries_quantity_positive;
alter table public.production_entries add constraint production_entries_quantity_positive check (quantity > 0) not valid;

create or replace function public.fn_guard_entry_duplicate()
returns trigger
language plpgsql security definer set search_path to 'public'
as $$
begin
  if exists (
    select 1 from public.production_entries e
     where e.worker_id = new.worker_id and e.operation_id = new.operation_id
       and e.entry_date = new.entry_date and e.quantity = new.quantity
       and e.id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid)
  ) then
    raise exception 'الإدخال ده متسجل قبل كده لنفس العامل ونفس العملية ونفس اليوم بنفس الكمية';
  end if;
  return new;
end $$;

drop trigger if exists trg_guard_entry_duplicate on public.production_entries;
create trigger trg_guard_entry_duplicate
  before insert or update on public.production_entries
  for each row execute function public.fn_guard_entry_duplicate();
