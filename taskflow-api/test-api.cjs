const assert=require('node:assert/strict');
const base=(process.env.TASKFLOW_API_URL || 'http://localhost:8787').replace(/\/+$/, '');
const valid={title:'  Перевірити HTTP API  ',status:'todo',priority:'high'};
const json=(payload)=>({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)});
const cors=(origin='http://localhost:5173')=>({method:'OPTIONS',headers:{Origin:origin,'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'Content-Type'}});
const cases=[
['GET /api/health','/api/health',{},200,d=>d.status==='ok','status = ok'],
['GET /api/tasks','/api/tasks',{},200,d=>d.total===3&&d.data.length===3,'total = 3'],
['GET status=done','/api/tasks?status=done',{},200,d=>d.total===1&&d.data[0].status==='done','total = 1, done'],
['GET q=kanban','/api/tasks?q=kanban',{},200,d=>d.total===1&&d.data[0].id===2,'total = 1, id = 2'],
['GET id=1','/api/tasks/1',{},200,d=>d.data.id===1,'id = 1'],
['GET id=999','/api/tasks/999',{},404,d=>d.error==='Not Found','Not Found'],
['GET status=invalid','/api/tasks?status=invalid',{},422,d=>!!d.fields.status,'fields.status'],
['POST правильні дані','/api/tasks/validate',json(valid),200,d=>d.valid===true&&d.normalized.title==='Перевірити HTTP API','valid = true; trim'],
['POST порожня назва','/api/tasks/validate',json({...valid,title:' '}),422,d=>!!d.fields.title,'fields.title'],
['POST некоректний JSON','/api/tasks/validate',{method:'POST',headers:{'Content-Type':'application/json'},body:'{'},400,d=>d.error==='Bad Request','Bad Request'],
['DELETE /api/tasks','/api/tasks',{method:'DELETE'},405,(d,r)=>d.error==='Method Not Allowed'&&r.headers.get('Allow')==='GET, OPTIONS','Method Not Allowed, Allow'],
['OPTIONS localhost','/api/tasks/validate',cors(),204,(d,r)=>r.headers.get('Access-Control-Allow-Origin')==='http://localhost:5173'&&r.headers.get('Access-Control-Allow-Methods').includes('POST'),'CORS: localhost'],
['POST назва 121 символ','/api/tasks/validate',json({...valid,title:'a'.repeat(121)}),422,d=>!!d.fields.title,'fields.title'],
['POST опис 501 символ','/api/tasks/validate',json({...valid,description:'a'.repeat(501)}),422,d=>!!d.fields.description,'fields.description'],
['POST невідомий статус','/api/tasks/validate',json({...valid,status:'invalid'}),422,d=>!!d.fields.status,'fields.status'],
['POST невідомий пріоритет','/api/tasks/validate',json({...valid,priority:'urgent'}),422,d=>!!d.fields.priority,'fields.priority'],
['GET невідомий шлях','/api/unknown',{},404,d=>d.error==='Not Found','Not Found'],
['GET priority=high','/api/tasks?priority=high',{},200,d=>d.total===1&&d.data[0].priority==='high','total = 1; high'],
['GET priority=invalid','/api/tasks?priority=invalid',{},422,d=>!!d.fields.priority,'fields.priority'],
['GET limit=1&offset=1','/api/tasks?limit=1&offset=1',{},200,d=>d.total===3&&d.data.length===1&&d.data[0].id===2,'id = 2; total = 3'],
['GET limit=-1','/api/tasks?limit=-1',{},422,d=>!!d.fields.limit,'fields.limit'],
['GET offset=1.5','/api/tasks?offset=1.5',{},422,d=>!!d.fields.offset,'fields.offset'],
['GET /api/stats','/api/stats',{},200,d=>d.total===3&&d.todo===1&&d.progress===1&&d.done===1,'3: todo=1, progress=1, done=1'],
['OPTIONS 127.0.0.1','/api/tasks/validate',cors('http://127.0.0.1:5173'),204,(d,r)=>r.headers.get('Access-Control-Allow-Origin')==='http://127.0.0.1:5173','CORS: 127.0.0.1'],
['OPTIONS сторонній Origin','/api/tasks/validate',cors('https://example.com'),403,(d,r)=>!r.headers.has('Access-Control-Allow-Origin'),'Origin не дозволено'],
['GET tasks після POST','/api/tasks',{},200,d=>d.total===3&&d.data.every(x=>x.title!=='Перевірити HTTP API'),'POST не зберігає запис'],
['POST коректні межі 120/500','/api/tasks/validate',json({title:'a'.repeat(120),description:'a'.repeat(500)}),200,d=>d.valid&&d.normalized.status==='todo'&&d.normalized.priority==='medium','valid; значення за замовчуванням'],
['POST null','/api/tasks/validate',json(null),400,d=>d.error==='Bad Request','Bad Request'],
['GET limit=0','/api/tasks?limit=0',{},200,d=>d.total===3&&d.data.length===0,'порожня сторінка; total = 3'],
['GET offset=99','/api/tasks?offset=99',{},200,d=>d.total===3&&d.data.length===0,'поза діапазоном; порожня сторінка'],
['GET status=done&priority=high','/api/tasks?status=done&priority=high',{},200,d=>d.total===0&&d.data.length===0,'фільтри поєднуються'],
];
(async()=>{let results=[];for(const [name,path,options,expected,check,note] of cases){let r=await fetch(base+path,options);let body=await r.text();let data=body?JSON.parse(body):null;const pass=r.status===expected&&check(data,r)&&(r.status===204||r.status===403||r.headers.get('Content-Type')?.includes('application/json; charset=utf-8')&&r.headers.get('Cache-Control')==='no-store');results.push({name,path,expected,actual:r.status,pass,note,data});console.log((pass?'PASS':'FAIL')+' | '+r.status+' | '+name+' | '+note)}assert(results.every(v=>v.pass));console.log(results.length+' / '+results.length+' passed')})().catch(e=>{console.error(e);process.exit(1)})
