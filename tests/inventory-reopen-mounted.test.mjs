import test, {after} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {createServer} from 'vite';

// Mount the actual application components. The Vite transform only exposes existing
// module bindings; component source, hooks, handlers, and toolbar are unchanged.
const {JSDOM} = createRequire(import.meta.url)('jsdom');
const dom = new JSDOM('<!doctype html><html><body></body></html>', {url: 'https://synthetic.test', pretendToBeVisual: true});
for (const name of ['window', 'document', 'HTMLElement', 'HTMLInputElement', 'HTMLSelectElement', 'HTMLButtonElement', 'MutationObserver', 'CustomEvent', 'Event', 'Element', 'Node', 'NodeFilter', 'getComputedStyle', 'requestAnimationFrame', 'cancelAnimationFrame', 'localStorage']) globalThis[name] = dom.window[name];
globalThis.IS_REACT_ACT_ENVIRONMENT = true;
// JSDOM does not lay out elements; resize observer delivery is outside these DOM tests.
globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
// Isolate cross-tab notifications as well as HTTP: no live browser tabs or Node handles.
const originalBroadcastChannel = globalThis.BroadcastChannel;
globalThis.BroadcastChannel = class { postMessage() {} close() {} };
const React = await import('react');
const {act} = React;
const {createRoot} = await import('react-dom/client');
const el = React.createElement;
const rootPath = fileURLToPath(new URL('..', import.meta.url)).replace(/\/$/, '');
const vite = await createServer({
  appType: 'custom', configFile: false,
  resolve: {alias: {'@': rootPath}},
  plugins: [{name: 'expose-app-components-for-mounted-tests', enforce: 'pre', transform(source, id) {
    if (id === `${rootPath}/app/page.tsx`) return `${source}\nexport {WarehouseContent};\n`;
  }}],
  server: {middlewareMode: true, hmr: false},
});
const app = await vite.ssrLoadModule('/app/page.tsx');
const originalFetch = globalThis.fetch;
globalThis.FormData = window.FormData;
after(async () => {globalThis.fetch = originalFetch; globalThis.BroadcastChannel = originalBroadcastChannel; await vite.close(); dom.window.close();});
const {reopenFailure}=await vite.ssrLoadModule('/lib/inventory-reopen.ts');
test('reopen explains the recovery step for each failure',()=>{
  for(const [status,pattern] of [[401,/đăng nhập lại/],[403,/quyền/],[409,/đối chiếu/],[423,/bảo trì/],[429,/Chờ/],[503,/Kiểm tra bản chốt/],[0,/kết nối/]])
    assert.match(reopenFailure(status),pattern);
});

test('commit then reopen in one tab, review conflict without auto-writing or losing reason', async()=>{
  const weekKey='2026-10-12',id='S1',reason='Điều chỉnh số lượng';
  const upload={key:'F1',weekKey:'',sourceFile:'test.xlsx',importedAt:'2026-10-12T00:00:00Z',status:'Chờ chốt',rows:[{sku:'TEST',name:'Synthetic',warehouse:'TP',qty:10}]};
  const snapshot={id,code:'TON-TEST',weekKey,weekStart:'12/10/2026',weekEnd:'18/10/2026',snapshotAt:upload.importedAt,status:'Đã chốt',items:[],createdBy:'test'};
  const posts=[];
  let records=[];
  globalThis.fetch=async(input,init={})=>{
    const url=new URL(String(input),window.location.href);
    assert.equal(url.origin,window.location.origin);
    if(url.pathname==='/api/inventory-import'){
      return Response.json({record:{...upload,weekKey,status:'Đã chốt',snapshotId:id},snapshot,snapshotRevision:'v1'});
    }
    if(init.method==='POST' && url.pathname==='/api/records'){
      const body=JSON.parse(init.body);
      posts.push(body);
      if(posts.length===1){
        records=[{key:id,revision:'v2',payload:{...snapshot,status:'Đã được Production_engine sử dụng'}}];
        return Response.json({error:'conflict'},{status:409});
      }
      return Response.json({ok:true,payload:body.payload,revision:'v3'});
    }
    return Response.json({records:url.searchParams.get('entity')==='inventory'?[{key:'F1',payload:upload}]:records});
  };
  const host=document.body.appendChild(document.createElement('div')),root=createRoot(host);
  const button=label=>[...host.querySelectorAll('button')].find(n=>n.textContent.trim().endsWith(label));
  const click=async label=>{assert.ok(button(label),label);await act(async()=>button(label).click());};
  try{
    await act(async()=>root.render(el(app.WarehouseContent,{section:'inventory',operator:'test',onOpenSku(){}})));
    await click('Chốt tồn');
    await choose(host.querySelector('.snapshot-panel select'),'F1');
    await change(host.querySelector('.snapshot-panel input[type=date]'),weekKey);
    await click('Xác nhận chốt tồn');
    await click('Mở chốt');
    host.querySelector('textarea[name=reason]').value=reason;
    await click('Xác nhận mở chốt');
    assert.equal(posts[0].expectedRevision,'v1');
    assert.match(host.textContent,/phiên bản đang xem/);
    await click('Kiểm tra bản chốt');
    assert.equal(posts.length,1);
    assert.equal(host.querySelector('textarea[name=reason]').value,reason);
    assert.match(host.querySelector('.snapshot-panel').textContent,/Production_engine/);
    await click('Xác nhận mở chốt');
    assert.equal(posts.length,2);
    assert.equal(posts[1].expectedRevision,'v2');
    assert.equal(posts[1].payload.reopenReason,reason);
    assert.equal(button('Mở chốt'),undefined);
  }finally{await act(async()=>root.unmount());host.remove();}
});
async function choose(node, value) {assert.ok(node, 'expected visible select'); await act(async () => {node.value = value; node.dispatchEvent(new window.Event('change', {bubbles: true}));}); assert.equal(node.value, value);}
async function change(node, value) {assert.ok(node, 'expected visible input'); await act(async () => {Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(node, value); node.dispatchEvent(new window.Event('input', {bubbles: true}));}); assert.equal(node.value, value);}
