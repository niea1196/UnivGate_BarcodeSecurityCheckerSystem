-- Prototype only: anonymous callers can permanently delete users.
-- Existing gate logs remain with user_id set to NULL.
create or replace function public.delete_user(p_id bigint) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.users where id = p_id;
  if not found then raise exception 'User not found'; end if;
end;
$$;
revoke all on function public.delete_user(bigint) from public;
grant execute on function public.delete_user(bigint) to anon, authenticated;
