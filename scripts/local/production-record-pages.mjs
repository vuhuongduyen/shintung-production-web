// Bound each D1 response by payload bytes, not just row count. Only trusted SQL
// predicates from server code are accepted here; values always use bindings.
// Scan lightweight keys in larger windows; reuse the remaining keys when a
// payload page reaches 512 KiB. This avoids two round trips per 100 small rows.
export async function readRecordPages(db,{table='app_records',largeKeyWindow=false,where='1',args=[],columns='entity,record_key,payload,updated_by,updated_at',payloadExpression='payload',sizeExpression=payloadExpression}={}){
 const selectedColumns=payloadExpression==='payload'?columns:columns.replace(/\bpayload\b/g,`(${payloadExpression}) AS payload`);
 // Only enlarge the metadata scan for order summaries. Keep the original
 // number of bound keys and byte budget for each payload query.
 const keyLimit=largeKeyWindow?3000:1000;
 const rows=[];let entity='',key='';
 for(;;){
  // Only the authenticated production GET adapter opts in. The inner LIMIT
  // bounds the window before computing running bytes on the projected data.
  // Keep metadata for the tail so it can use the existing bounded page reader.
  const inline=db.inlineProductionPage===true && table==='app_records' &&
    columns==='entity,record_key,payload,updated_by,updated_at';
  const scope=`FROM ${table} WHERE (${where}) AND (entity>? OR (entity=? AND record_key>?)) ORDER BY entity,record_key LIMIT ${keyLimit}`;
  const query=inline ? `SELECT entity,record_key,bytes,updated_by,updated_at,
    CASE WHEN total_bytes<=524288 THEN payload END AS first_payload
    FROM (SELECT *,sum(bytes) OVER (ORDER BY entity,record_key ROWS UNBOUNDED PRECEDING) AS total_bytes
      FROM (SELECT *,length(CAST(payload AS BLOB)) AS bytes
        FROM (SELECT ${selectedColumns} ${scope})))
    ORDER BY entity,record_key` :
    `SELECT entity,record_key,length(CAST((${sizeExpression}) AS BLOB)) AS bytes ${scope}`;
  const candidates=(await db.prepare(query).bind(...args,entity,entity,key).all()).results;
  if(!candidates.length)break;
  // The key window already tells us every page boundary. Fetch up to three
  // independent, byte-bounded pages together rather than waiting for each one.
  // Promise.all preserves record ordering even when responses finish out of order.
  const pages=[];let chosen=[],bytes=0;
  for(const row of candidates){
   if(inline && row.first_payload!=null && !chosen.length){
    rows.push({entity:row.entity,record_key:row.record_key,payload:row.first_payload,updated_by:row.updated_by,updated_at:row.updated_at});
    continue;
   }
   if(chosen.length>=1000||(chosen.length&&bytes+row.bytes>512*1024)){pages.push(chosen);chosen=[];bytes=0;}
   chosen.push([row.entity,row.record_key]);bytes+=row.bytes;
  }
  if(chosen.length)pages.push(chosen);
  for(let start=0;start<pages.length;start+=3){
   const results=await Promise.all(pages.slice(start,start+3).map(keys=>db.prepare(`SELECT ${selectedColumns} FROM ${table} WHERE (${where}) AND (entity,record_key) IN (SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]') FROM json_each(?)) ORDER BY entity,record_key`).bind(...args,JSON.stringify(keys)).all()));
   for(const result of results)rows.push(...result.results);
  }
  const last=candidates.at(-1);entity=last.entity;key=last.record_key;
  // A short key window exhausted the scope; a second empty metadata query
  // cannot add anything to this request's snapshot.
  if(candidates.length<keyLimit)break;
 }
 return rows;
}
