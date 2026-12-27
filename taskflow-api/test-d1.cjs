const assert = require('node:assert/strict');
const BASE = process.env.API_URL || 'http://localhost:8787';
let passed=0, failed=0, pid, tid, tid2;
const tag='PZ10 '+Date.now();
async function req(method, route, body, extra={}) {
  const headers={...extra.headers};
  if(body!==undefined&&!headers['Content-Type'])headers['Content-Type']='application/json';
  const r=await fetch(BASE+'/api'+route,{method,headers,body:body===undefined?undefined:extra.raw?body:JSON.stringify(body)});
  const raw=await r.text();return {status:r.status, body:raw?JSON.parse(raw):null, headers:r.headers};
}
async function check(name,method,route,expected,body,verify=()=>{},extra={}){
  try {const r=await req(method,route,body,extra); assert.equal(r.status,expected);verify(r);passed++;console.log('PASS | '+r.status+' | '+name);return r;}
  catch(e){failed++;console.log('FAIL | '+name+' | '+e.message);throw e;}
}
(async()=>{
  try{
    await check('Health','GET','/health',200,undefined,r=>assert.equal(r.body.database,'connected'));
    let r=await check('Create project','POST','/projects',201,{name:tag,description:'D1 test'},r=>assert.match(r.body.data.id,/^[0-9a-f-]{36}$/));
    pid=r.body.data.id;
    await check('Read project','GET','/projects/'+pid,200,undefined,r=>assert.equal(r.body.data.name,tag));
    await check('Update project','PUT','/projects/'+pid,200,{name:tag+' updated'},r=>assert.equal(r.body.data.name,tag+' updated'));
    const payload={title:tag+' CRUD',description:'D1 persistence',status:'todo',priority:'high',projectId:pid,dueDate:'2027-01-15'};
    r=await check('Create linked task','POST','/tasks',201,payload,r=>assert.equal(r.body.data.projectId,pid));tid=r.body.data.id;
    await check('Read task','GET','/tasks/'+tid,200,undefined,r=>assert.equal(r.body.data.dueDate,'2027-01-15'));
    await check('Update task','PUT','/tasks/'+tid,200,{...payload,status:'done'},r=>assert.equal(r.body.data.status,'done'));
    r=await check('Second task','POST','/tasks',201,{title:tag+' another',status:'todo'});tid2=r.body.data.id;
    await check('Filter status and search','GET','/tasks?status=done&q='+encodeURIComponent(tag),200,undefined,r=>assert.deepEqual(r.body.data.map(x=>x.id),[tid]));
    await check('Search literal wildcard','GET','/tasks?q='+encodeURIComponent(tag+'%'),200,undefined,r=>assert.equal(r.body.total,0));
    await check('Pagination','GET','/tasks?q='+encodeURIComponent(tag)+'&limit=1&offset=1',200,undefined,r=>{assert.equal(r.body.total,2);assert.equal(r.body.data.length,1);});
    await check('Statistics','GET','/statistics',200,undefined,r=>{const s=r.body.data;assert.ok(s.done>=1);assert.equal(s.total,s.todo+s.in_progress+s.done);});
    await check('Blank title','POST','/tasks',400,{title:' '},r=>assert.match(r.body.error,/title/));
    await check('Invalid status','POST','/tasks',400,{title:tag,status:'invalid'});
    await check('Missing project','POST','/tasks',400,{title:tag,projectId:'nonexistent'},r=>assert.equal(r.body.error,'Project not found'));
    await check('Invalid deadline','POST','/tasks',400,{title:tag,dueDate:'2027-02-30'});
    await check('Invalid priority','POST','/tasks',400,{title:tag,priority:'urgent'});
    await check('Invalid status filter','GET','/tasks?status=invalid',400);
    await check('Invalid limit','GET','/tasks?limit=101',400);
    await check('Invalid offset','GET','/tasks?offset=-1',400);
    await check('Malformed JSON','POST','/tasks',400,'{bad',r=>assert.equal(r.body.error,'Invalid JSON'),{raw:true});
    await check('Wrong content type','POST','/tasks',415,'text',()=>{},{raw:true,headers:{'Content-Type':'text/plain'}});
    await check('Missing record','GET','/tasks/nonexistent',404);
    await check('CORS preflight','OPTIONS','/tasks',204,undefined,r=>assert.equal(r.headers.get('access-control-allow-origin'),'http://localhost:5173'),{headers:{Origin:'http://localhost:5173','Access-Control-Request-Method':'PUT'}});
    await check('Foreign origin','OPTIONS','/tasks',403,undefined,()=>{},{headers:{Origin:'https://example.invalid'}});
    await check('Method not allowed','PATCH','/tasks/'+tid,405,undefined,r=>assert.match(r.headers.get('allow'),/PUT/));
    await check('Delete project','DELETE','/projects/'+pid,204,undefined,r=>assert.equal(r.body,null));pid=null;
    await check('Task remains, projectId null','GET','/tasks/'+tid,200,undefined,r=>assert.equal(r.body.data.projectId,null));
    await check('Delete task','DELETE','/tasks/'+tid,204);const deleted=tid;tid=null;
    await check('Read deleted task','GET','/tasks/'+deleted,404);
    await check('Delete missing record','DELETE','/tasks/'+deleted,404);
    await check('Delete second task','DELETE','/tasks/'+tid2,204);tid2=null;
  }catch(e){process.exitCode=1;}
  finally{for(const [type,id] of [['tasks',tid],['tasks',tid2],['projects',pid]])if(id)try{await req('DELETE','/'+type+'/'+id);}catch{};console.log(passed+' passed, '+failed+' failed');}
})();
