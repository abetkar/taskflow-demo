import { HttpError, json, body, text } from './http.js';

const statuses = ['todo', 'in_progress', 'done'];
const priorities = ['low', 'medium', 'high'];
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fields = {
  projects: ['name', 'description'],
  tasks: ['title', 'description', 'status', 'priority', 'projectId', 'dueDate'],
};

function choice(value, allowed) {
  if (!allowed.includes(value)) throw new HttpError(400, 'Invalid value');
  return value;
}

function date(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
      !Number.isFinite(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value) {
    throw new HttpError(400, 'Invalid dueDate');
  }
  return value;
}

function resultRow(table, row) {
  // Teacher's API uses project_id; the previous D1 schema uses projectId.
  return table === 'tasks' ? { ...row, project_id: row.projectId } : row;
}

async function values(db, table, data, owner, previous = {}) {
  if (table === 'projects') {
    return [text(data.name, 100), text(data.description ?? previous.description ?? '', 2000, false)];
  }
  if (Object.hasOwn(data, 'project_id') && Object.hasOwn(data, 'projectId') &&
      data.project_id !== data.projectId) throw new HttpError(400, 'Invalid project');
  const project = Object.hasOwn(data, 'project_id') ? data.project_id : data.projectId ?? null;
  if (project !== null) {
    if (typeof project !== 'string' || !uuid.test(project)) throw new HttpError(404, 'Project not found');
    const row = await db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?')
      .bind(project, owner).first();
    if (!row) throw new HttpError(404, 'Project not found');
  }
  return [
    text(data.title, 150), text(data.description ?? '', 2000, false),
    choice(data.status ?? 'todo', statuses),
    choice(data.priority ?? 'medium', priorities), project,
    date(Object.hasOwn(data, 'dueDate') ? data.dueDate : previous.dueDate ?? null),
  ];
}

export async function resourceRoute(request, db, path, owner) {
  const match = path.match(/^\/api\/(tasks|projects)(?:\/([^/]+))?$/);
  if (!match) throw new HttpError(404, 'Not found');
  const [, table, id = null] = match;
  if (id !== null && !uuid.test(id)) throw new HttpError(404, 'Not found');
  const method = request.method;
  const columns = fields[table]; // Only server-side allowed tables/column names.

  if (method === 'GET' && id === null) {
    const { results } = await db.prepare(`SELECT * FROM ${table} WHERE owner_id = ?
      ORDER BY createdAt DESC, id DESC`).bind(owner).all();
    return json(results.map(row => resultRow(table, row)));
  }
  if (method === 'GET' && id !== null) {
    const row = await db.prepare(`SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`)
      .bind(id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(resultRow(table, row));
  }
  if (method === 'POST' && id === null) {
    const v = await values(db, table, await body(request), owner);
    const now = new Date().toISOString();
    const placeholders = columns.map(() => '?').join(', ');
    const row = await db.prepare(`INSERT INTO ${table}
      (id, ${columns.join(', ')}, owner_id, createdAt, updatedAt)
      VALUES (?, ${placeholders}, ?, ?, ?) RETURNING *`)
      .bind(crypto.randomUUID(), ...v, owner, now, now).first();
    return json(resultRow(table, row), 201);
  }
  if (method === 'PUT' && id !== null) {
    // Check target ownership before validating payload; a foreign ID always returns 404.
    const previous = await db.prepare(`SELECT * FROM ${table} WHERE id = ? AND owner_id = ?`)
      .bind(id, owner).first();
    if (!previous) throw new HttpError(404, 'Not found');
    const v = await values(db, table, await body(request), owner, previous);
    const assignments = columns.map(f => f + ' = ?').join(', ');
    const row = await db.prepare(`UPDATE ${table} SET ${assignments}, updatedAt = ?
      WHERE id = ? AND owner_id = ? RETURNING *`)
      .bind(...v, new Date().toISOString(), id, owner).first();
    if (!row) throw new HttpError(404, 'Not found');
    return json(resultRow(table, row));
  }
  if (method === 'DELETE' && id !== null) {
    if (table === 'projects') {
      // The owner condition and linked-task guard are in the same statement.
      const result = await db.prepare(`DELETE FROM projects WHERE id = ? AND owner_id = ?
        AND NOT EXISTS (SELECT 1 FROM tasks WHERE projectId = ? AND owner_id = ?)`)
        .bind(id, owner, id, owner).run();
      if (!result.meta.changes) {
        const existing = await db.prepare('SELECT id FROM projects WHERE id = ? AND owner_id = ?')
          .bind(id, owner).first();
        if (existing) throw new HttpError(409, 'Project is not empty');
        throw new HttpError(404, 'Not found');
      }
    } else {
      const result = await db.prepare('DELETE FROM tasks WHERE id = ? AND owner_id = ?')
        .bind(id, owner).run();
      if (!result.meta.changes) throw new HttpError(404, 'Not found');
    }
    return json({ ok: true });
  }
  throw new HttpError(405, 'Method not allowed');
}
