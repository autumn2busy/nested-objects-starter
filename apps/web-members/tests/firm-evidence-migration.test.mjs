import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import test from 'node:test'

const require = createRequire(import.meta.url)
const { PGlite } = require('@electric-sql/pglite')
const migration = readFileSync(new URL('../../../supabase/migrations/20261214183604_firm_directory_evidence_and_recommendations.sql', import.meta.url), 'utf8')

async function database(t) {
  const db = new PGlite()
  t.after(() => db.close())
  await db.exec(`
    create role anon;
    create role authenticated;
    create role service_role bypassrls;
    create table public.firms (
      id integer primary key, name text not null, is_published boolean not null,
      rating numeric, contractor_rating numeric, description text,
      updated_at timestamptz not null default now()
    );
    alter table public.firms enable row level security;
    grant usage on schema public to anon, authenticated, service_role;
    grant select, insert, update, delete on public.firms to anon, authenticated, service_role;
    create policy published_read on public.firms for select to anon, authenticated using (is_published);
    create policy admin_write on public.firms for all to service_role using (true) with check (true);
    insert into public.firms values
      (1, 'Published fixture', true, 1, 1, 'Existing description', '2026-01-01T00:00:00Z'),
      (2, 'Unpublished fixture', false, 4, 4, 'Existing private listing', '2026-01-02T00:00:00Z');
  `)
  return db
}

async function asRole(db, role, run) {
  assert.ok(['anon', 'authenticated', 'service_role'].includes(role))
  await db.exec(`set role ${role}`)
  try { return await run() } finally { await db.exec('reset role') }
}

test('additive migration preserves firm facts, ratings, publication, timestamps, policies and grants', async t => {
  const db = await database(t)
  const facts = 'select id, name, is_published, rating, contractor_rating, description, updated_at from public.firms order by id'
  const policies = "select policyname, roles, cmd, qual, with_check from pg_policies where schemaname = 'public' and tablename = 'firms' order by policyname"
  const grants = "select grantee, privilege_type from information_schema.role_table_grants where table_schema = 'public' and table_name = 'firms' order by grantee, privilege_type"
  const before = { rows: (await db.query(facts)).rows, policies: (await db.query(policies)).rows, grants: (await db.query(grants)).rows }
  await db.exec(migration)
  assert.deepEqual((await db.query(facts)).rows, before.rows)
  assert.deepEqual((await db.query(policies)).rows, before.policies)
  assert.deepEqual((await db.query(grants)).rows, before.grants)
  assert.deepEqual((await db.query('select recommendation_status, recommendation_note, recommendation_reviewed_at, directory_evidence from public.firms')).rows,
    Array.from({ length: 2 }, () => ({ recommendation_status: 'not_reviewed', recommendation_note: null, recommendation_reviewed_at: null, directory_evidence: {} })))
  await db.exec(migration)
  assert.deepEqual((await db.query(facts)).rows, before.rows)
})

test('a recommendation requires a real status, bounded public explanation and review date', async t => {
  const db = await database(t)
  await db.exec(migration)
  await assert.rejects(db.exec("update public.firms set recommendation_status = 'low_rating' where id = 1"), { code: '23514' })
  await assert.rejects(db.exec("update public.firms set recommendation_status = 'not_recommended' where id = 1"), { code: '23514' })
  await assert.rejects(db.exec("update public.firms set recommendation_note = 'Undated endorsement' where id = 1"), { code: '23514' })
  await assert.rejects(db.query("update public.firms set recommendation_status = 'not_recommended', recommendation_note = $1, recommendation_reviewed_at = now() where id = 1", ['x'.repeat(801)]), { code: '23514' })
  await db.exec("update public.firms set recommendation_status = 'not_recommended', recommendation_note = 'Editorial decision. Retained for reference.', recommendation_reviewed_at = '2026-12-14T00:00:00Z' where id = 1")
  const row = (await db.query('select recommendation_status, is_published, rating, contractor_rating from public.firms where id = 1')).rows[0]
  assert.deepEqual(row, { recommendation_status: 'not_recommended', is_published: true, rating: '1', contractor_rating: '1' })
})

test('public evidence must be an object within the bounded payload size', async t => {
  const db = await database(t)
  await db.exec(migration)
  for (const invalid of [[], null, 'unverified', 7, { excessive: 'x'.repeat(262144) }]) {
    await assert.rejects(db.query('update public.firms set directory_evidence = $1::jsonb where id = 1', [JSON.stringify(invalid)]), { code: '23514' })
  }
  await db.query('update public.firms set directory_evidence = $1::jsonb where id = 1', [JSON.stringify({ schema_version: 1, services: { status: 'not_reviewed', records: [] } })])
  assert.equal((await db.query("select directory_evidence->>'schema_version' as version from public.firms where id = 1")).rows[0].version, '1')
})

test('existing browser RLS can read published evidence but cannot change recommendations or insert records', async t => {
  const db = await database(t)
  await db.exec(migration)
  for (const role of ['anon', 'authenticated']) {
    await asRole(db, role, async () => {
      const rows = (await db.query('select id, recommendation_status, directory_evidence from public.firms')).rows
      assert.deepEqual(rows, [{ id: 1, recommendation_status: 'not_reviewed', directory_evidence: {} }])
      assert.deepEqual((await db.query("update public.firms set recommendation_status = 'recommended', recommendation_note = 'Unwanted', recommendation_reviewed_at = now() returning id")).rows, [])
      assert.deepEqual((await db.query("update public.firms set directory_evidence = '{\"unsupported\":true}'::jsonb returning id")).rows, [])
      await assert.rejects(db.exec("insert into public.firms (id, name, is_published) values (3, 'Unwanted', true)"), { code: '42501' })
    })
  }
  await asRole(db, 'service_role', async () => {
    assert.equal((await db.query("update public.firms set directory_evidence = '{\"schema_version\":1}'::jsonb where id = 1 returning id")).rows.length, 1)
  })
})
