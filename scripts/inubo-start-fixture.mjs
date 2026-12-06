import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';

const input = path => readFileSync(new URL(path,import.meta.url),'utf8');
const verify = (path, expected) => {
  const sql=input(path);
  assert.equal(createHash('sha256').update(sql,'utf8').digest('hex'),expected,
    'Inubo fixture source changed; reconcile DB contract before changing this hash');
  return sql;
};
export function loadInuboSql() {
  const named = verify('./fixtures/inubo/legacy-named.sql','75f78738cc33d4cc0a95cbc39e6e9d9d1e5625062b62b2576d5c2e5680ed42a2');
  const guest = verify('../docs/chameleonjp-lab/sql/inubo-lab-integration.sql','171fc09732dd8ea6c1ea45fb5f97cd88cdcc26ec98bb58e17ad3880809590ae1');
  const cut = '\n-- The live catalog entry is enabled';
  const statements = guest.split(cut);
  assert.equal(statements.length,2);
  assert.match(statements[1],/INSERT INTO public.games/);
  // Catalog registration is unrelated and the test must never register Inubo.
  return {
    named,guest:statements[0]+'\nCOMMIT;',
    candidate:input('../docs/chameleonjp-lab/sql/inubo-guest-start-batch-v1.sql'),
    regression:input('./fixtures/inubo/native-regression.sql'),
  };
}
export function runInuboNative({bootstrap, run}) {
  assert.equal(bootstrap("select inet_server_addr() is null and current_database()='start_fixture' and current_setting('server_version_num')::int/10000=17;"),'t');
  assert.equal(bootstrap("select count(*) from pg_database where datname='inubo_batch_fixture';"),'0');
  bootstrap('create database inubo_batch_fixture template template0;');
  assert.equal(run("select inet_server_addr() is null and current_database()='inubo_batch_fixture' and current_setting('server_version_num')::int/10000=17;"),'t');
  const files=loadInuboSql();
  for (const sql of [files.named,files.guest,files.candidate,files.regression]) run(sql);
  return {scope:'isolated PostgreSQL 17',test:'inubo dates, named overlap, receipt high-water',result:'pass'};
}
