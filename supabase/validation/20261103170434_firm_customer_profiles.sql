-- FIRM-005. Catalog-only verification for the approved private profile database.
-- Expect five true results. Missing objects or roles are a failed prerequisite.
-- This does not exercise credentials, authenticate a firm or read customer rows.
with expected_tables(name) as (
  values ('firm_customer_accounts'), ('firm_customer_memberships'), ('firm_customer_profile_events')
),
expected_functions(signature) as (
  values ('public.read_firm_customer_profile(text,text,boolean)'),
         ('public.save_firm_customer_profile(text,text,boolean,integer,jsonb)')
),
checks as (
  select t.name as object_name,
    c.relkind = 'r' and c.relrowsecurity and c.relforcerowsecurity
    and not exists (select 1 from pg_catalog.pg_policy where polrelid = c.oid)
    and not exists (
      select 1 from (values ('anon'), ('authenticated'), ('service_role')) as roles(role_name)
      where has_table_privilege(roles.role_name, c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
         or has_any_column_privilege(roles.role_name, c.oid, 'SELECT, INSERT, UPDATE, REFERENCES')
    ) as ok
  from expected_tables t
  left join pg_catalog.pg_class c on c.oid = to_regclass('public.' || t.name)
  union all
  select f.signature,
    p.prosecdef and 'search_path=""' = any(p.proconfig)
    and p.prorettype = 'jsonb'::regtype
    and has_function_privilege('service_role', p.oid, 'EXECUTE')
    and not has_function_privilege('anon', p.oid, 'EXECUTE')
    and not has_function_privilege('authenticated', p.oid, 'EXECUTE')
    and not exists (
      select 1 from pg_catalog.pg_proc other
      where other.pronamespace = p.pronamespace and other.proname = p.proname and other.oid <> p.oid
    )
  from expected_functions f
  left join pg_catalog.pg_proc p on p.oid = to_regprocedure(f.signature)
)
select object_name, coalesce(ok, false) as passed from checks order by object_name;
