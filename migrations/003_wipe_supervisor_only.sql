-- Fix (3): only the supervisor may wipe all entries or the audit trail.
-- The accountant role keeps everything else it has; these two destructive calls are narrowed to supervisor.
create or replace function public.fn_delete_all_entries()
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_count integer;
begin
  if coalesce(public."current_role"(), '') <> 'supervisor' then
    raise exception 'delete all entries is supervisor-only';
  end if;
  select count(*) into v_count from public.production_entries where id is not null;
  delete from public.production_entries where id is not null;
  perform public.fn_audit('delete_all_entries','production_entries',null,null,jsonb_build_object('deleted',v_count));
  return v_count;
end $$;

create or replace function public.fn_delete_all_audit_logs(p_from timestamp with time zone default null, p_to timestamp with time zone default null)
returns integer
language plpgsql
security definer
set search_path to 'public'
as $$
declare v_count integer;
begin
  if coalesce(public."current_role"(), '') <> 'supervisor' then
    raise exception 'delete audit logs is supervisor-only';
  end if;
  select count(*) into v_count from public.audit_logs
   where (p_from is null or created_at >= p_from) and (p_to is null or created_at <= p_to);
  delete from public.audit_logs
   where (p_from is null or created_at >= p_from) and (p_to is null or created_at <= p_to);
  return v_count;
end $$;
