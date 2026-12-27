const origins = new Set(['http://localhost:5173', 'http://127.0.0.1:5173']);
const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const resources = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'],
};
class ApiError extends Error {
  constructor(status, message, allow) { super(message); this.status = status; this.allow = allow; }
}
function field(value, name, max, required = false) {
  if (typeof value !== 'string') throw new ApiError(400, name + ': expected string');
  const s = value.trim();
  if ((required && !s) || s.length > max) throw new ApiError(400, name + ': invalid length');
  return s;
}
async function readBody(request) {
  if (request.headers.get('Content-Type')?.split(';')[0].trim().toLowerCase() !== 'application/json')
    throw new ApiError(415, 'Expected application/json');
  let body;
  try { body = await request.json(); } catch { throw new ApiError(400, 'Invalid JSON'); }
  if (!body || typeof body !== 'object' || Array.isArray(body))
    throw new ApiError(400, 'Expected JSON object');
  return body;
}
function validDate(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)
    throw new ApiError(400, 'Invalid dueDate');
  return value;
}
async function validate(db, type, input) {
  const description = field(input.description ?? '', 'description', 2000);
  if (type === 'projects') return {name: field(input.name, 'name', 100, true), description};
  const title = field(input.title, 'title', 150, true);
  const status = input.status ?? 'todo';
  const priority = input.priority ?? 'medium';
  if (!statuses.includes(status)) throw new ApiError(400, 'Invalid status');
  if (!priorities.includes(priority)) throw new ApiError(400, 'Invalid priority');
  const projectId = input.projectId ?? null;
  if (projectId !== null) {
    if (typeof projectId !== 'string' || !projectId) throw new ApiError(400, 'Invalid projectId');
    if (!await db.prepare('SELECT id FROM projects WHERE id = ?').bind(projectId).first())
      throw new ApiError(400, 'Project not found');
  }
  const dueDate = validDate(input.dueDate);
  return {title, description, status, priority, projectId, dueDate};
}
function numberParam(params, name, max) {
  const s = params.get(name);
  if (s === null) return null;
  if (!/^\d+$/.test(s) || !Number.isSafeInteger(Number(s)) || Number(s) > max)
    throw new ApiError(400, 'Invalid ' + name);
  return Number(s);
}
async function listTasks(db, url) {
  const p = url.searchParams, where = [], values = [];
  for (const [name, allowed] of [['status', statuses], ['priority', priorities]]) {
    if (p.has(name)) {
      const val = p.get(name);
      if (!allowed.includes(val)) throw new ApiError(400, 'Invalid ' + name);
      where.push(name + ' = ?'); values.push(val);
    }
  }
  if (p.has('q')) {
    const q = field(p.get('q'), 'q', 150);
    if (q) {
      where.push("title LIKE ? ESCAPE '\\'");
      values.push('%' + q.replace(/[\\%_]/g, '\\$&') + '%');
    }
  }
  const limit = numberParam(p, 'limit', 100), offset = numberParam(p, 'offset', 100000);
  const condition = where.length ? ' WHERE ' + where.join(' AND ') : '';
  const total = await db.prepare('SELECT COUNT(*) AS total FROM tasks' + condition).bind(...values).first();
  let sql = 'SELECT * FROM tasks' + condition + ' ORDER BY createdAt DESC, id DESC';
  if (limit !== null || offset !== null) {
    sql += ' LIMIT ? OFFSET ?'; values.push(limit ?? -1, offset ?? 0);
  }
  const result = await db.prepare(sql).bind(...values).all();
  return {data: result.results, total: total.total};
}
async function statistics(db) {
  const rows = await db.prepare('SELECT status, COUNT(*) AS count FROM tasks GROUP BY status').all();
  const result = {total: 0, todo: 0, in_progress: 0, done: 0};
  for (const row of rows.results) { result[row.status] = row.count; result.total += row.count; }
  return result;
}
async function crud(req, db, type, id, json, url) {
  const fields = resources[type], method = req.method;
  const allow = id ? 'GET, PUT, DELETE, OPTIONS' : 'GET, POST, OPTIONS';
  if (method === 'GET' && !id) {
    if (type === 'tasks') return json(await listTasks(db, url));
    return json({data: (await db.prepare('SELECT * FROM projects ORDER BY createdAt DESC, id DESC').all()).results});
  }
  if (method === 'GET' && id) {
    const row = await db.prepare('SELECT * FROM ' + type + ' WHERE id = ?').bind(id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({data: row});
  }
  if (method === 'POST' && !id) {
    const body = await validate(db, type, await readBody(req));
    const now = new Date().toISOString();
    const columns = ['id', ...fields, 'createdAt', 'updatedAt'];
    const sql = 'INSERT INTO ' + type + ' (' + columns.join(', ') + ') VALUES (' + columns.map(() => '?').join(', ') + ') RETURNING *';
    const row = await db.prepare(sql).bind(crypto.randomUUID(), ...fields.map(key => body[key]), now, now).first();
    return json({data: row}, 201);
  }
  if (method === 'PUT' && id) {
    const body = await validate(db, type, await readBody(req));
    const sql = 'UPDATE ' + type + ' SET ' + fields.map(key => key + ' = ?').join(', ') + ', updatedAt = ? WHERE id = ? RETURNING *';
    const row = await db.prepare(sql).bind(...fields.map(key => body[key]), new Date().toISOString(), id).first();
    if (!row) throw new ApiError(404, 'Not found');
    return json({data: row});
  }
  if (method === 'DELETE' && id) {
    const result = await db.prepare('DELETE FROM ' + type + ' WHERE id = ?').bind(id).run();
    if (!result.meta.changes) throw new ApiError(404, 'Not found');
    return new Response(null, {status: 204, headers: json.headers});
  }
  throw new ApiError(405, 'Method not allowed', allow);
}
export async function handleApi(request, env, legacy) {
  const origin = request.headers.get('Origin');
  const headers = new Headers({'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Origin'});
  if (origins.has(origin)) {
    headers.set('Access-Control-Allow-Origin', origin);
    headers.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    headers.set('Access-Control-Allow-Headers', 'Content-Type');
  }
  const json = (body, status = 200, extras = {}) => {
    const h = new Headers(headers);
    for (const [k, v] of Object.entries(extras)) h.set(k, v);
    return new Response(JSON.stringify(body), {status, headers: h});
  };
  json.headers = headers;
  try {
    if (origin && !origins.has(origin)) throw new ApiError(403, 'Origin not allowed');
    if (request.method === 'OPTIONS') return new Response(null, {status: 204, headers});
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '') || '/';
    if (path === '/api/tasks/validate' && legacy) return legacy.fetch(request, env);
    if (['/api/health', '/api/statistics', '/api/stats'].includes(path)) {
      if (request.method !== 'GET') throw new ApiError(405, 'Method not allowed', 'GET, OPTIONS');
      if (path === '/api/health') {
        await env.DB.prepare('SELECT 1 AS ok').first();
        return json({status: 'ok', database: 'connected', service: 'taskflow-api'});
      }
      const counts = await statistics(env.DB);
      // /api/stats retained for the previous exercise.
      return json(path === '/api/stats' ? {total: counts.total, todo: counts.todo, progress: counts.in_progress, done: counts.done} : {data: counts});
    }
    const match = /^\/api\/(projects|tasks)(?:\/([^/]+))?$/.exec(path);
    if (!match) throw new ApiError(404, 'Route not found');
    let id;
    try { id = match[2] ? decodeURIComponent(match[2]) : undefined; } catch { throw new ApiError(400, 'Invalid id'); }
    return await crud(request, env.DB, match[1], id, json, url);
  } catch (error) {
    if (error instanceof ApiError) return json({error: error.message}, error.status, error.allow ? {Allow: error.allow} : {});
    // Handle a concurrent removal of the parent between validation and SQL.
    if (String(error?.message).includes('FOREIGN KEY constraint failed')) return json({error:'Project not found'}, 400);
    console.error(error);
    return json({error:'Internal server error'}, 500);
  }
}
