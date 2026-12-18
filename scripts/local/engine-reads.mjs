import {monday} from '../../lib/production-plan.mjs';
import {recordRevision} from '../../lib/record-revision.mjs';

// Engine versions are append-only. Capture keys first, including legacy keys
// without a date prefix. Never transfer the weekly metrics to discover a week.
export async function engineIndex(db) {
  const rows = [];
  let after = null;
  for (;;) {
    const page = (await db.prepare(`SELECT record_key,updated_at,
      CASE WHEN json_valid(payload) THEN json_extract(payload,'$.week') END AS week
      FROM app_records WHERE entity='production_engine' AND (? IS NULL OR record_key>?)
      ORDER BY record_key LIMIT 500`).bind(after,after).all()).results;
    rows.push(...page);
    if (page.length < 500) break;
    after = page.at(-1).record_key;
  }
  // Stable sort preserves key order on equal timestamps.
  return rows.sort((a,b)=>a.updated_at===b.updated_at?0:a.updated_at>b.updated_at?-1:1);
}

export async function engineByKey(db,key) {
  if (typeof key !== 'string') return null;
  return db.prepare("SELECT record_key,payload,updated_by,updated_at FROM app_records WHERE entity='production_engine' AND record_key=?").bind(key).first();
}

export async function planEngines(db,week) {
  const entries = (await engineIndex(db)).filter(r=>monday(r.week)===week);
  const sources = [];
  for (const entry of entries) {
    const row = await engineByKey(db,entry.record_key);
    if (!row) continue;
    const {week:date,rows,generatedAt,_deleted} = JSON.parse(row.payload);
    sources.push({key:row.record_key,updatedAt:row.updated_at,payload:{week:date,rows,generatedAt,_deleted}});
  }
  return sources;
}

export async function engineResponse(db,params,project=p=>p) {
  const headers = {'Content-Type':'application/json','Cache-Control':'no-store'};
  const index = await engineIndex(db);
  if (params.get('view')==='weeks') {
    return Response.json({records:index.map(r=>({key:r.record_key,payload:{week:r.week}}))},{headers});
  }
  const week = params.get('week');
  const entries = week===null ? index : index.filter(r=>r.week===week);
  // Old clients still request the full history. Stream one version per pull
  // so neither the D1 response nor Worker memory grows with total payload.
  let offset = 0, emitted = false;
  const encoder = new TextEncoder();
  return new Response(new ReadableStream({
    start(controller) { controller.enqueue(encoder.encode('{"records":[')); },
    async pull(controller) {
      while (offset < entries.length) {
        const row = await engineByKey(db,entries[offset++].record_key);
        if (!row) continue;
        const value = JSON.parse(row.payload);
        if (week!==null && (value.week!==week || !Array.isArray(value.rows))) continue;
        const record = {key:row.record_key,payload:project(value),updatedBy:row.updated_by,
          updatedAt:row.updated_at,revision:await recordRevision(row.payload)};
        controller.enqueue(encoder.encode((emitted?',':'')+JSON.stringify(record)));
        emitted = true;
        if (week!==null) break;
        return;
      }
      controller.enqueue(encoder.encode(']}'));
      controller.close();
    }
  }),{headers});
}
