import { openDB } from 'idb';
const dbPromise=openDB('taskflow-board-v12',1,{upgrade(db){
  db.createObjectStore('snapshots',{keyPath:'owner'});
  const outbox=db.createObjectStore('outbox',{keyPath:['owner','taskId']});
  outbox.createIndex('owner','owner');
}});
export async function readBoard(owner){
  const db=await dbPromise;
  const tx=db.transaction(['snapshots','outbox']);
  const [snapshot,pending]=await Promise.all([tx.objectStore('snapshots').get(owner),tx.objectStore('outbox').index('owner').getAll(owner)]);
  await tx.done;
  return {cards:snapshot?.cards??[],pending};
}
export async function enqueue(owner,card,status){
  const db=await dbPromise;
  await db.add('outbox',{owner,taskId:card.id,title:card.title,status,version:card.status_version,opId:crypto.randomUUID(),issue:null});
}
export async function settle(owner,decisions,cards){
  const db=await dbPromise;
  const tx=db.transaction(['snapshots','outbox'],'readwrite');
  const box=tx.objectStore('outbox');
  for(const {edit,issue,issueStatus} of decisions){
    const key=[owner,edit.taskId]; const current=await box.get(key);
    if(current?.opId!==edit.opId) continue;
    if(issue) await box.put({...current,issue,issueStatus}); else await box.delete(key);
  }
  await tx.objectStore('snapshots').put({owner,cards});
  await tx.done;
}
export async function discard(owner,edit){
  const db=await dbPromise; const tx=db.transaction('outbox','readwrite');
  const key=[owner,edit.taskId]; const current=await tx.store.get(key);
  if(current?.opId===edit.opId) await tx.store.delete(key);
  await tx.done;
}
