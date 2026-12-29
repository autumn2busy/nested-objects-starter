-- Disposable database only. Run after the migration and before provisioning any writer.
begin;
do $$ begin
  if exists (select 1 from firm_intake.writers) or exists (select 1 from firm_intake.inquiries)
    then raise exception 'Only run against an empty local intake schema'; end if;
  if has_table_privilege('anon','firm_intake.inquiries','select,insert,update,delete')
    or has_table_privilege('authenticated','firm_intake.inquiries','select,insert,update,delete')
    or has_table_privilege('anon','firm_intake.writers','select,insert,update,delete')
    or has_function_privilege('authenticated','public.submit_firm_inquiry(uuid,text,jsonb)','execute')
    then raise exception 'unexpected direct access'; end if;
end $$;
insert into firm_intake.writers values
  ('preview',sha256(convert_to(repeat('b',64),'UTF8'))),
  ('production',sha256(convert_to(repeat('c',64),'UTF8')));
set local role anon;
do $$
declare
  data jsonb := '{"company":"Test Only","interest":"coverage","offer":"campaign","area":"Example","scope":"Test","email":"qa@example.test","route":""}';
  rid uuid := gen_random_uuid();
  src text := repeat('e',64);
begin
  assert public.submit_firm_inquiry(rid,src,data)='unavailable';
  perform set_config('request.headers',jsonb_build_object('x-firm-intake',repeat('a',64))::text,true);
  assert public.submit_firm_inquiry(rid,src,data)='unavailable';
  perform set_config('request.headers',jsonb_build_object('x-firm-intake',repeat('b',64))::text,true);
  assert public.submit_firm_inquiry(rid,src,data || '{"offer":"featured"}')='invalid';
  assert public.submit_firm_inquiry(rid,src,data || '{"status":"closed"}')='invalid';
  assert public.submit_firm_inquiry(rid,src,data || '{"email":"bad"}')='invalid';
  assert public.submit_firm_inquiry(rid,src,data)='received';
  assert public.submit_firm_inquiry(rid,src,data)='received';
  assert public.submit_firm_inquiry(rid,src,data || '{"company":"different"}')='conflict';
  for i in 1..4 loop
    assert public.submit_firm_inquiry(gen_random_uuid(),src,data)='received';
  end loop;
  assert public.submit_firm_inquiry(gen_random_uuid(),src,data)='limited';
  assert public.submit_firm_inquiry(rid,src,data)='received';
  perform set_config('request.headers',jsonb_build_object('x-firm-intake',repeat('c',64))::text,true);
  assert public.submit_firm_inquiry(rid,src,data)='received';
end;
$$;
reset role;
do $$ begin
  assert (select count(*) from firm_intake.inquiries where environment='preview')=5;
  assert (select count(*) from firm_intake.inquiries where environment='production' and status='new')=1;
end $$;
rollback;
