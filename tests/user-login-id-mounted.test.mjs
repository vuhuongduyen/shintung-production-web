import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
import {JSDOM} from 'jsdom';

test('editing the visible ID submits the permanent key and never posts a password',async()=>{
 const dom=new JSDOM('<main></main>',{url:'https://test.invalid/'});
 for(const name of ['window','document','HTMLElement','Node','Event'])globalThis[name]=dom.window[name];
 globalThis.IS_REACT_ACT_ENVIRONMENT=true;
 const React=await import('react'),{act}=React,{createRoot}=await import('react-dom/client');
 const source=readFileSync('app/page.tsx','utf8');
 const js=ts.transpileModule(source.slice(source.indexOf('function UserManagementV2()'),source.indexOf('type PermissionRecord =')),{
  compilerOptions:{jsx:ts.JsxEmit.React,target:ts.ScriptTarget.ES2022},fileName:'users.tsx'
 }).outputText;
 const staff={login:'staff',name:'Test',department:'QLSX',company:'SHINTUNG',active:true,role:'USER'};
 const quick={...staff,login:'LINE_A',authMode:'quick_line',line:'A'};
 const calls=[];
 const Panel=vm.runInNewContext(js+';UserManagementV2',{
  React,...React,FormData:window.FormData,clientSessionGeneration:()=>1,
  useDepartmentRecords:()=>({departments:[]}),cachedSystemUsers:()=>[staff,quick],
  rememberSystemUsers:()=>{},permissionRecordsCache:null,departmentName:()=>'',confirm:()=>true,
  PageTitle:'h1',StandardToolbar:()=>null,toolbarConfig:{action:()=>{},note:()=>{}},
  DataTable:'div',DataCell:({children,className})=>React.createElement('td',{className},children),
  ManualPagination:()=>null,AdminOperationNotice:({message})=>message,
  FeedbackActionButton:({disabledExplanation,...props})=>React.createElement('button',props),
  recordFetch:async(path,init)=>{calls.push([path,JSON.parse(init.body)]);return Response.json({payload:{...staff,loginId:'newid'}});}
 });
 const host=document.querySelector('main'),root=createRoot(host);
 const click=async el=>act(async()=>el.click());
 try{
  await act(async()=>root.render(React.createElement(Panel)));
  await click(host.querySelector('.edit-user-link'));
  const input=host.querySelector('input[name=login]');
  assert.equal(input.readOnly,false);
  input.value='newid';
  await click(host.querySelector('button[type=submit]'));
  assert.deepEqual(calls,[['/api/records',{entity:'users',key:'staff',renameLogin:'newid',payload:{login:'staff'}}]]);
  assert.equal(host.querySelector('.user-login').textContent,'newid');
  await click(host.querySelector('form .ghost-button'));
  await click(host.querySelectorAll('.edit-user-link')[1]);
  assert.equal(host.querySelector('input[name=login]').readOnly,true);
 }finally{await act(async()=>root.unmount());dom.window.close();}
});
