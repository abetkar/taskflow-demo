import { body, HttpError, json } from './http.js';
const statuses = ['todo','in_progress','done'];
export async function changeStatus(request,db,id,owner) {
  if(request.method !== 'PATCH') throw new HttpError(405,'Method not allowed');
  const {status,version}=await body(request);
  if(!statuses.includes(status)||!Number.isSafeInteger(version)||version<0) throw new HttpError(400,'Invalid status or version');
  const result=await db.prepare('UPDATE tasks SET status = ?, updatedAt = ? WHERE id = ? AND owner_id = ? AND status_version = ? AND status <> ?')
    .bind(status,new Date().toISOString(),id,owner,version,status).run();
  if(result.meta.changes) return json({ok:true});
  const row=await db.prepare('SELECT status FROM tasks WHERE id=? AND owner_id=?').bind(id,owner).first();
  if(!row) throw new HttpError(404,'Task not found');
  if(row.status===status) return json({ok:true});
  throw new HttpError(409,'Status changed on the server');
}
