const {PGlite} = require('@electric-sql/pglite')
const {readFile} = require('node:fs/promises')
const {join} = require('node:path')

// Fresh in-memory receiver for each test. Keep the staged default closed.
module.exports = async function spinnerDb() {
  const db = await PGlite.create()
  try {
    const staged = join(__dirname,'../../docs/chameleonjp-lab/staged')
    await db.exec(await readFile(join(__dirname,'lab-batch-foundation.sql'),'utf8'))
    await db.exec(`create table private.lab_counted_start_modes_v1(game_slug text primary key);
      insert into public.games values ('head_spinner',true);
      insert into private.lab_counted_start_modes_v1 values ('head_spinner');`)
    await db.exec(await readFile(join(staged,'fresh-batch-receiver/receiver-only.sql'),'utf8'))
    await db.exec(await readFile(join(staged,'head-spinner/counts.sql'),'utf8'))
    await db.exec("insert into private.lab_play_batch_modes_v1(game_slug,first_play_day) values ('head_spinner','2025-01-01')")
    return db
  } catch (error) {
    await db.close()
    throw error
  }
}
