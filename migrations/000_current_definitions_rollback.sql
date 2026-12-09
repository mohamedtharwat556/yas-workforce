-- Snapshot of the CURRENT production function bodies, taken before any change.
-- Rollback for 002/003: re-run the fn_delete_all_* bodies below to restore them,
-- and 'drop trigger if exists trg_guard_profile_fields on public.profiles;' to undo 002.

-- fn_delete_all_audit_logs
CREATE OR REPLACE FUNCTION public.fn_delete_all_audit_logs(p_from timestamp with time zone DEFAULT NULL::timestamp with time zone, p_to timestamp with time zone DEFAULT NULL::timestamp with time zone)
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare v_count integer;
begin
  if coalesce(public."current_role"(), '') not in ('supervisor','accountant') then
    raise exception 'delete audit logs is supervisor/accountant-only';
  end if;
  select count(*) into v_count from public.audit_logs
   where (p_from is null or created_at >= p_from) and (p_to is null or created_at <= p_to);
  delete from public.audit_logs
   where (p_from is null or created_at >= p_from) and (p_to is null or created_at <= p_to);
  return v_count;
end;
$function$;

-- fn_delete_all_entries
CREATE OR REPLACE FUNCTION public.fn_delete_all_entries()
 RETURNS integer
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_count integer;
begin
  if coalesce(public."current_role"(), '') not in ('supervisor', 'accountant') then
    raise exception 'delete all entries is supervisor/accountant-only';
  end if;

  -- ملاحظة: شرط WHERE إجباري لأن إمتداد supautils في Supabase يرفض DELETE بدون WHERE.
  select count(*) into v_count from public.production_entries where id is not null;
  delete from public.production_entries where id is not null;

  perform public.fn_audit(
    'delete_all_entries',
    'production_entries',
    null,
    null,
    jsonb_build_object('deleted', v_count)
  );

  return v_count;
end;
$function$;

-- fn_guard_role_change
CREATE OR REPLACE FUNCTION public.fn_guard_role_change()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
begin
  -- ????? ??????? ?? ???? ?????? (???? ?????? ???????)
  if auth.uid() is null then
    return new;
  end if;

  if new.role is distinct from old.role then
    if coalesce(public."current_role"(), '') not in ('supervisor','accountant') then
      raise exception '??? ????? ?????? ???????';
    end if;
    if coalesce(public."current_role"(), '') <> 'accountant'
       and (new.role = 'accountant' or old.role = 'accountant') then
      raise exception '????? ???? �????????� ???? ???? ???????? ???';
    end if;
  end if;

  return new;
end;
$function$;

