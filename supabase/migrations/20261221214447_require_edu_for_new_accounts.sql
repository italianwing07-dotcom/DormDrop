-- Match the registration form at account creation, including registrations
-- that do not use our web client. Existing accounts, resets and logins are unchanged.
create or replace function public.dormloot_check_signup_email()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if new.email is null or new.email !~* '^[^[:space:]@]+@[^[:space:]@]+[.]edu$' then
    raise exception 'DormLoot requires a school .edu email to sign up.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke execute on function public.dormloot_check_signup_email() from public, anon, authenticated;

drop trigger if exists dormloot_check_signup_email on auth.users;
create trigger dormloot_check_signup_email
before insert on auth.users
for each row execute function public.dormloot_check_signup_email();
