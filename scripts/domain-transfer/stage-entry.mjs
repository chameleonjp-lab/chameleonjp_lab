import {copyFile,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';

export const marker = '<script src="./lab-entry-v1.js"></script>';
export async function stageLabEntry(stage) {
  // Run last, after the live directory has been rendered, on both release paths.
  await copyFile(new URL('./lab-entry.js',import.meta.url), join(stage,'lab-entry-v1.js'));
  for (const name of ['index.html','games.html','ranking.html','inubo-ranking.html','terms.html']) {
    const path=join(stage,name);
    const html=await readFile(path,'utf8');
    const charset=/<meta charset="utf-8"\s*\/?>/i;
    if (!charset.test(html) || html.includes(marker)) throw Error('Unexpected Lab document: '+name);
    await writeFile(path,html.replace(charset,tag=>tag+marker));
  }
}
