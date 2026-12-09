-- الدخول بالاسم أو الإيميل: resolve_login بيدور على الإيميل من الاسم العربي أو الإيميل المحلي
-- بيغطي المشرف والمحاسب (@yas.com) كمان، مش الفنيين بس (@yas.local)
create or replace function public.resolve_login(p_name text)
returns text
language sql
stable security definer
set search_path to 'public'
as $$
  select p.email
  from public.profiles p
  where p.email is not null
    and coalesce(p.status, 'active') = 'active'
    and (
      lower(p.email) = lower(trim(p_name))
      or (p.name_ar is not null and public._norm_name(p.name_ar) = public._norm_name(p_name))
      or (p.full_name is not null and public._norm_name(p.full_name) = public._norm_name(p_name))
      or public._norm_name(split_part(p.email, '@', 1)) = public._norm_name(p_name)
    )
  order by case
    when lower(p.email) = lower(trim(p_name)) then 0
    when p.name_ar is not null and public._norm_name(p.name_ar) = public._norm_name(p_name) then 1
    when p.full_name is not null and public._norm_name(p.full_name) = public._norm_name(p_name) then 2
    else 3
  end
  limit 1
$$;
