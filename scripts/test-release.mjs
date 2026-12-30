import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:8787/api';let count=0;
async function call(path,method='GET',body,token){
 const r=await fetch(base+path,{method,headers:{'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 return {code:r.status,body:await r.json()};
}
function eq(a,b,label){assert.deepEqual(a,b,label);console.log('PASS',++count,label);}
const pw='Control-TaskFlow-2026!';const a=await call('/auth/register','POST',{email:'p12-api-'+randomUUID()+'@example.test',password:pw});eq(a.code,201,'register A');const b=await call('/auth/register','POST',{email:'p12-api-'+randomUUID()+'@example.test',password:pw});eq(b.code,201,'register B');
const ta=a.body.token,tb=b.body.token;
const project=await call('/projects','POST',{name:'Реліз API'},ta);eq(project.code,201,'create project');
const task=await call('/tasks','POST',{title:'Контроль API',status:'todo',project_id:project.body.id},ta);eq(task.code,201,'create task');eq(task.body.status_version,0,'initial version');const id=task.body.id,p='/tasks/'+id;
eq((await call(p+'/status','PATCH',{status:'in_progress',version:0},ta)).code,200,'PATCH 200');
let row=await call(p,'GET',undefined,ta);eq(row.body.status,'in_progress','status changed');eq(row.body.status_version,1,'version 1');
eq((await call(p+'/status','PATCH',{status:'in_progress',version:0},ta)).code,200,'repeat 200');
eq((await call(p,'GET',undefined,ta)).body.status_version,1,'repeat unchanged');
eq((await call(p+'/status','PATCH',{status:'done',version:0},ta)).code,409,'stale conflict');
eq((await call(p,'GET',undefined,ta)).body.status,'in_progress','server state preserved');
eq((await call(p+'/status','PATCH',{status:'done',version:1},tb)).code,404,'foreign owner');
eq((await call('/tasks','GET',undefined,tb)).body,[],'B isolated');
eq((await call(p+'/status','PATCH',{status:'invalid',version:1},ta)).code,400,'invalid status');
eq((await call(p+'/status','PATCH',{status:'done',version:-1},ta)).code,400,'invalid version');
eq((await call(p+'/status','PATCH',{status:'done',version:1})).code,401,'session required');
eq((await call(p,'PUT',{title:'Контроль API',status:'in_progress',description:'test',project_id:project.body.id},ta)).code,200,'CRUD edit same status');
eq((await call(p,'GET',undefined,ta)).body.status_version,1,'description no bump');
eq((await call(p,'PUT',{title:'Контроль API',status:'done',project_id:project.body.id},ta)).code,200,'CRUD edit status');
eq((await call(p,'GET',undefined,ta)).body.status_version,2,'trigger bump');
eq((await call(p,'DELETE',undefined,ta)).code,200,'delete test task');
eq((await call(p+'/status','PATCH',{status:'todo',version:2},ta)).code,404,'deleted task');
eq((await call('/projects/'+project.body.id,'DELETE',undefined,ta)).code,200,'cleanup test project');
eq((await call('/health')).body,{ok:true},'health');
console.log(count+' assertions passed');
