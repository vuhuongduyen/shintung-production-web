import {productionBoundedRead} from './production-bounded-read.mjs';
import {productionDisplayStore,displayOnlyWorkflow} from './production-display-store.mjs';
import {productionApiFetch} from './production-api';
import {clientReadGeneration,subscribeClientReadInvalidation} from './data-sync';
import {createProductionSnapshotCache} from './production-snapshot-cache.mjs';
type Row=Record<string,any>;
const pages=new Map<string,ReturnType<typeof createProductionSnapshotCache<Row>>>();
export function clearProductionPages(){for(const cache of pages.values())cache.clear();pages.clear();}
subscribeClientReadInvalidation(reason=>{if(reason==='session')clearProductionPages();});
function rememberPage(url:string,identity:string,key:string,value:Row,startedAt:number) {
 const {neighbors,...current}=value;
 productionDisplayStore.put('page:'+key,current);
 if(!Array.isArray(neighbors)||current.pageSize!==10||!current.supported)return;
 const request=new URL(url,'https://local.invalid');
 if(request.pathname!=='/api/production-order-pages'||Number(request.searchParams.get('page'))!==current.page)return;
 for(const neighbor of neighbors){
  const page=neighbor?.page;
  if(!Number.isSafeInteger(page)||page<1||Math.abs(current.page-page)!==1)continue;
  const count=Math.min(10,current.total-(page-1)*10);
  if(count<1||!Array.isArray(neighbor.orders)||neighbor.orders.length!==count)continue;
  request.searchParams.set('page',String(page));
  const target=request.pathname+request.search;
  entry(target,identity).prime({...current,page,orders:neighbor.orders,filters:{...current.filters,page}},startedAt);
 }
}
function entry(url:string,identity:string){
 const key=JSON.stringify([identity,url]);let cache=pages.get(key);
 if(!cache){cache=createProductionSnapshotCache<Row>({getGeneration:clientReadGeneration,restore:()=>displayOnlyWorkflow(productionDisplayStore.get('page:'+key)),remember:(value:Row,startedAt=0)=>rememberPage(url,identity,key,value,startedAt),fetcher:async()=>{
  const data=await productionBoundedRead(productionApiFetch,url,{cache:'no-store'});
  if(data.supported!==false&&(data.supported!==true||!Array.isArray(data.orders)||!Number.isSafeInteger(data.total)||!Number.isSafeInteger(data.page)||!data.totals||!data.rights))throw Error('Phản hồi danh sách báo công không hợp lệ.');
  return data;
 }});pages.set(key,cache);
 if(pages.size>12){const oldest=pages.keys().next().value;if(oldest&&oldest!==key){pages.get(oldest)?.clear();pages.delete(oldest);}}
 }
 return cache;
}
export function retainedProductionPage(url:string,identity:string){return entry(url,identity).snapshot();}
export function cachedProductionPage(url:string,identity:string){return entry(url,identity).freshSnapshot();}
export function readProductionPage(url:string,identity:string,force=false){return entry(url,identity).read(force).catch(error=>{if(error?.status===401||error?.status===403){clearProductionPages();productionDisplayStore.clear();}throw error;});}
