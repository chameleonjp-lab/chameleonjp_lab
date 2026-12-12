// Produce arguments for Supabase query_logs, without credentials or network I/O.
// Always pass both ISO bounds. Omitting them would select the last 24 hours.
import {pathToFileURL} from 'node:url';
const sources = new Set(['edge_logs','postgres_logs','function_edge_logs']);
function instant(value) {
  if (!/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d(?:Z|\+09:00)$/.test(value) ||
      new Date(value.slice(0,19)+'Z').toISOString().slice(0,19)!==value.slice(0,19)) throw Error('Specify UTC or JST, including seconds');
  return Date.parse(value);
}
export function logWindow(source,start,end,now=Date.now()) {
  if(!sources.has(source)) throw Error('Select one log source');
  const from=instant(start), to=instant(end);
  if(!(from<to && to<=now && to-from<=15*60*1000)) throw Error('Use a past incident window of at most 15 minutes');
  return {project_id:'mlpnjgezrnhdxsxolyzj',iso_timestamp_start:new Date(from).toISOString(),
    iso_timestamp_end:new Date(to).toISOString(),
    sql:"select source, count(*) as events from logs where source = '"+source+"' group by source"};
}
if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  if(process.argv.length!==5) throw Error('Provide source, start and end');
  console.log(JSON.stringify(logWindow(...process.argv.slice(2)),null,2));
}
