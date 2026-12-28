'use strict';
// Local, disposable API checks for practical 11. No real credentials are used.
// Deliberately does not print tokens, passwords, salts, hashes or whole responses.
const { randomUUID, randomBytes } = require('node:crypto');
const base = process.env.API_URL || 'http://localhost:8787';
const url = new URL(base);
if (url.protocol !== 'http:' || !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname))
  throw new Error('Use only the local Worker, e.g. http://localhost:8787');
const prefix = url.href.replace(/\/$/, '') + (url.pathname.endsWith('/api') ? '' : '/api');
const runId = randomUUID().slice(0, 8);
const emails = {
  a: 'pz11-a-' + runId + '@example.test',
  b: 'pz11-b-' + runId + '@example.test',
  limited: 'pz11-limit-' + runId + '@example.test',
};
const password = 'Lab-' + randomBytes(18).toString('hex') + '!';
const wrongPassword = 'Bad-' + randomBytes(18).toString('hex') + '!';
const dummyToken = randomBytes(32).toString('hex');
const tokens = new Set();
const created = [];
const failures = [];
const statuses = [];
let a, b, tokenA, tokenB, registrationTokenA, projectA, taskA;

function need(condition, label) {
  if (!condition) throw new Error(label);
}
function status(res, expected) {
  need(res.status === expected, 'Expected HTTP ' + expected + ', got HTTP ' + res.status);
}
function authenticated(result, expectedEmail) {
  const j = result.body;
  need(j && typeof j === 'object' && typeof j.token === 'string' && /^[a-f0-9]{64}$/.test(j.token),
    'Auth response did not contain a random-token-shaped 64 hex value');
  need(j.user && typeof j.user.id === 'string' && j.user.email === expectedEmail,
    'Expected public account identifier and synthetic email');
  for (const key of ['password', 'password_hash', 'salt', 'token_hash', 'tokenHash'])
    need(!(key in j) && !(key in j.user), 'Unexpected private field');
  return j;
}
function taskProject(row) {
  if (!row || typeof row !== 'object') return undefined;
  return 'project_id' in row ? row.project_id : row.projectId;
}
function ownRow(row, id) {
  return row && typeof row === 'object' && row.id === id;
}
function ownerValue(row) {
  return row && (row.owner_id ?? row.ownerId);
}
async function request(method, path, token, data) {
  const headers = { Accept: 'application/json' };
  if (token !== undefined) headers.Authorization = 'Bearer ' + token;
  if (data !== undefined) headers['Content-Type'] = 'application/json';
  let response;
  try {
    response = await fetch(prefix + path, {
      method, headers,
      ...(data === undefined ? {} : { body: JSON.stringify(data) }),
      cache: 'no-store',
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new Error('Local Worker request failed: ' + method + ' ' + path.replace(/\/[a-f0-9-]{20,}$/i, '/{id}'));
  }
  const text = await response.text();
  let body = null;
  if (text) {
    try { body = JSON.parse(text); }
    catch { throw new Error('Worker returned non-JSON with HTTP ' + response.status); }
  }
  const result = { status: response.status, body, noStore: /(?:^|,)\s*no-store\s*(?:,|$)/i.test(response.headers.get('Cache-Control') || '') };
  statuses.push(result);
  return result;
}

async function check(number, name, run) {
  try {
    const summary = await run();
    console.log('PASS | ' + number + ' | ' + name + ' | ' + summary);
  } catch (error) {
    failures.push(number);
    console.error('FAIL | ' + number + ' | ' + name + ' | ' + (error?.message || 'verification failed'));
    // Later numbered checks rely on real successfully-created IDs/tokens.
    throw error;
  }
}
function credential(email, pw = password) { return { email, password: pw }; }
function taskBody(overrides = {}) {
  return { title: 'Практична 11: Task A', description: 'Temporary auth test',
    status: 'todo', priority: 'medium', project_id: null, ...overrides };
}
function remember(type, id, token) {
  need(typeof id === 'string' && id.length > 0, 'Expected TEXT resource identifier');
  created.push({ type, id, token, deleted: false });
}
function markDeleted(type, id) {
  const found = created.find(record => record.type === type && record.id === id);
  if (found) found.deleted = true;
}
async function cleanup() {
  for (const type of ['tasks', 'projects']) {
    for (const entry of created.filter(item => item.type === type && !item.deleted)) {
      try {
        const result = await request('DELETE', '/' + type + '/' + encodeURIComponent(entry.id), entry.token);
        if (result.status === 200 || result.status === 404) entry.deleted = true;
      } catch {}
    }
  }
  for (const token of tokens) {
    try { await request('POST', '/auth/logout', token); } catch {}
  }
}
async function run() {
  await check('01', 'Реєстрація нового email A', async () => {
    const r = await request('POST', '/auth/register', undefined, credential(emails.a));
    status(r, 201);
    const j = authenticated(r, emails.a);
    a = j.user; registrationTokenA = j.token; tokens.add(j.token);
    return 'HTTP 201; public user + token returned (secret omitted)';
  });
  await check('02', 'Повторна реєстрація A', async () => {
    const r = await request('POST', '/auth/register', undefined, credential(emails.a));
    status(r, 409); need(typeof r.body?.error === 'string', 'Expected error message');
    return 'HTTP 409; duplicate email rejected';
  });
  await check('03', 'Неправильний пароль A', async () => {
    const r = await request('POST', '/auth/login', undefined, credential(emails.a, wrongPassword));
    status(r, 401); need(typeof r.body?.error === 'string' && !r.body.token, 'Expected rejection, not a token');
    return 'HTTP 401; invalid credentials rejected';
  });
  await check('04', 'Правильний пароль A', async () => {
    const r = await request('POST', '/auth/login', undefined, credential(emails.a));
    status(r, 200);
    const j = authenticated(r, emails.a);
    need(j.user.id === a.id && j.token !== registrationTokenA, 'Expected same account and a new token');
    tokenA = j.token; tokens.add(tokenA);
    return 'HTTP 200; account A and new token (secret omitted)';
  });
  await check('05', 'GET /tasks без токена', async () => {
    const r = await request('GET', '/tasks');
    status(r, 401); need(typeof r.body?.error === 'string', 'Expected error message');
    return 'HTTP 401; private route requires a session';
  });
  await check('06', 'GET /auth/me з tokenA', async () => {
    const r = await request('GET', '/auth/me', tokenA);
    status(r, 200);
    need(r.body?.id === a.id && r.body.email === emails.a, 'Expected public identity of account A');
    need(Object.keys(r.body).every(key => ['id', 'email'].includes(key)), 'Unexpected identity fields');
    return 'HTTP 200; public identity A confirmed';
  });
  await check('07', 'POST /projects і /tasks з tokenA', async () => {
    const p = await request('POST', '/projects', tokenA, { name: 'Практична 11: Project A' });
    status(p, 201);
    need(p.body?.name === 'Практична 11: Project A', 'Project A not created');
    projectA = p.body; remember('projects', projectA.id, tokenA);
    const t = await request('POST', '/tasks', tokenA, taskBody({ project_id: projectA.id }));
    status(t, 201); need(t.body?.title === taskBody().title && taskProject(t.body) === projectA.id, 'Linked task A not created');
    taskA = t.body; remember('tasks', taskA.id, tokenA);
    return 'HTTP 201 / 201; project A and linked task A created';
  });
  // Account B is an independent fixture for scenarios 8–12.
  await check('fixture B', 'Реєстрація окремого акаунта B', async () => {
    const r = await request('POST', '/auth/register', undefined, credential(emails.b));
    status(r, 201);
    const j = authenticated(r, emails.b);
    need(j.user.id !== a.id && j.token !== tokenA, 'Account B must be independent');
    b = j.user; tokenB = j.token; tokens.add(tokenB);
    return 'HTTP 201; independent account B';
  });
  await check('08', 'GET /tasks з tokenB', async () => {
    const r = await request('GET', '/tasks', tokenB);
    status(r, 200);
    need(Array.isArray(r.body) && r.body.length === 0, 'New account B should own no tasks');
    return 'HTTP 200; [] — records from A and prior ownerless records are not visible';
  });
  await check('09', 'GET /tasks/{idA} з tokenB', async () => {
    const r = await request('GET', '/tasks/' + taskA.id, tokenB);
    status(r, 404); return 'HTTP 404; foreign task is hidden';
  });
  await check('10', 'PUT /tasks/{idA} з tokenB', async () => {
    const r = await request('PUT', '/tasks/' + taskA.id, tokenB, taskBody({ title: 'Foreign edit attempt' }));
    status(r, 404); return 'HTTP 404; foreign task cannot be changed';
  });
  await check('11', 'DELETE /tasks/{idA} з tokenB', async () => {
    const r = await request('DELETE', '/tasks/' + taskA.id, tokenB);
    status(r, 404); return 'HTTP 404; foreign task cannot be deleted';
  });
  await check('12', 'POST /tasks з чужим project_id', async () => {
    const r = await request('POST', '/tasks', tokenB, taskBody({ project_id: projectA.id }));
    status(r, 404); return 'HTTP 404; project A cannot be attached by B';
  });
  await check('13', 'PUT /tasks/{idA} з tokenA', async () => {
    const r = await request('PUT', '/tasks/' + taskA.id, tokenA,
      taskBody({ project_id: projectA.id, status: 'done', priority: 'high' }));
    status(r, 200);
    need(ownRow(r.body, taskA.id) && r.body.status === 'done' && r.body.priority === 'high', 'Own task status/priority not updated');
    return 'HTTP 200; status=done, priority=high for own record';
  });
  await check('14', 'DELETE /projects/{idA} з завданням', async () => {
    const r = await request('DELETE', '/projects/' + projectA.id, tokenA);
    status(r, 409); return 'HTTP 409; project with task not removed';
  });

  // Additional verified CRUD and ownership checks before logging out A.
  await check('+1', 'Власні списки та проєкт A', async () => {
    const list = await request('GET', '/projects', tokenA);
    status(list, 200); need(Array.isArray(list.body) && list.body.length === 1 && ownRow(list.body[0], projectA.id), 'Project list A incorrect');
    const t = await request('GET', '/tasks/' + taskA.id, tokenA);
    status(t, 200); need(ownRow(t.body, taskA.id) && t.body.status === 'done' && t.body.priority === 'high', 'Task A lost or changed');
    const updated = await request('PUT', '/projects/' + projectA.id, tokenA, { name: 'Практична 11: Project A updated' });
    status(updated, 200); need(ownRow(updated.body, projectA.id) && updated.body.name.endsWith('updated'), 'Own project edit failed');
    return 'HTTP 200 / 200 / 200; list, read and edit verified';
  });
  await check('+2', 'Чужий проєкт приховано для B', async () => {
    const list = await request('GET', '/projects', tokenB);
    status(list, 200); need(Array.isArray(list.body) && list.body.length === 0, 'B can see foreign projects');
    const read = await request('GET', '/projects/' + projectA.id, tokenB);
    status(read, 404);
    const write = await request('PUT', '/projects/' + projectA.id, tokenB, { name: 'Forbidden' });
    status(write, 404);
    const del = await request('DELETE', '/projects/' + projectA.id, tokenB);
    status(del, 404);
    return 'HTTP 200 [] / 404 / 404 / 404; list and by-ID checks';
  });
  await check('+3', 'Підміна клієнтського owner_id ігнорується', async () => {
    const p = await request('POST', '/projects', tokenA, { name: 'Owner spoof test', owner_id: b.id });
    status(p, 201); remember('projects', p.body?.id, tokenA);
    const t = await request('POST', '/tasks', tokenA, taskBody({ title: 'Owner spoof task', owner_id: b.id, project_id: p.body.id }));
    status(t, 201); remember('tasks', t.body?.id, tokenA);
    // The server must use A from its session, never B from request JSON.
    const aRead = await request('GET', '/tasks/' + t.body.id, tokenA);
    status(aRead, 200); need(ownRow(aRead.body, t.body.id), 'A does not own created item');
    if (ownerValue(aRead.body) !== undefined) need(ownerValue(aRead.body) === a.id, 'Spoofed owner accepted');
    const bRead = await request('GET', '/tasks/' + t.body.id, tokenB);
    status(bRead, 404);
    const change = await request('PUT', '/tasks/' + t.body.id, tokenA, taskBody({ title: 'Owner spoof edit', project_id: p.body.id, owner_id: b.id }));
    status(change, 200);
    const bAfter = await request('GET', '/tasks/' + t.body.id, tokenB);
    status(bAfter, 404);
    const delTask = await request('DELETE', '/tasks/' + t.body.id, tokenA);
    status(delTask, 200); markDeleted('tasks', t.body.id);
    const delProject = await request('DELETE', '/projects/' + p.body.id, tokenA);
    status(delProject, 200); markDeleted('projects', p.body.id);
    return 'HTTP 201; A retains ownership after POST/PUT, B gets 404; test resources deleted';
  });
  await check('+4', 'Видалення власних завдань і проєктів', async () => {
    const d1 = await request('DELETE', '/tasks/' + taskA.id, tokenA);
    status(d1, 200); need(d1.body?.ok === true, 'Expected successful task delete');
    markDeleted('tasks', taskA.id);
    const t = await request('GET', '/tasks/' + taskA.id, tokenA);
    status(t, 404);
    const d2 = await request('DELETE', '/projects/' + projectA.id, tokenA);
    status(d2, 200); need(d2.body?.ok === true, 'Expected successful project delete');
    markDeleted('projects', projectA.id);
    const p = await request('GET', '/projects/' + projectA.id, tokenA);
    status(p, 404);
    return 'HTTP 200 / 404 / 200 / 404; own records removed only';
  });
  await check('15', 'POST /auth/logout з tokenA', async () => {
    const r = await request('POST', '/auth/logout', tokenA);
    status(r, 200); need(r.body?.ok === true, 'Expected success response');
    tokens.delete(tokenA);
    return 'HTTP 200; server-side session revoked';
  });
  await check('16', 'GET /auth/me зі старим tokenA', async () => {
    const r = await request('GET', '/auth/me', tokenA);
    status(r, 401); return 'HTTP 401; revoked token rejected';
  });
  await check('17', 'GET /tasks з вигаданим токеном', async () => {
    const r = await request('GET', '/tasks', dummyToken);
    status(r, 401); return 'HTTP 401; unknown token rejected';
  });
  await check('+5', 'Повторний вхід після виходу', async () => {
    const r = await request('POST', '/auth/login', undefined, credential(emails.a));
    status(r, 200);
    const j = authenticated(r, emails.a);
    need(j.token !== tokenA, 'Relogin reused a revoked token');
    tokens.add(j.token);
    const me = await request('GET', '/auth/me', j.token);
    status(me, 200); need(me.body?.id === a.id, 'Relogin identity mismatch');
    return 'HTTP 200 / 200; fresh session for same account';
  });
  await check('+6', 'Обмеження частоти спроб входу', async () => {
    const signup = await request('POST', '/auth/register', undefined, credential(emails.limited));
    status(signup, 201); const j = authenticated(signup, emails.limited); tokens.add(j.token);
    const actual = [];
    for (let i = 0; i < 6; i++) {
      const r = await request('POST', '/auth/login', undefined, credential(emails.limited, wrongPassword));
      actual.push(r.status);
    }
    need(actual.slice(0, 5).every(s => s === 401) && actual[5] === 429, 'Unexpected login-limit status sequence: ' + actual.join(','));
    const blocked = await request('POST', '/auth/login', undefined, credential(emails.limited));
    status(blocked, 429);
    return 'HTTP ' + actual.join(' / ') + '; correct password still blocked during window (429)';
  });
  await check('+7', 'Cache-Control: no-store', async () => {
    need(statuses.length > 0 && statuses.every(item => item.noStore), 'One or more API responses lack no-store');
    return 'Verified no-store for ' + statuses.length + ' actual HTTP responses';
  });
}

(async () => {
  console.log('Практична 11 — локальні API-перевірки, тільки синтетичні облікові записи.');
  let passed = false;
  try {
    await run();
    passed = true;
  } catch {
    // Never print caught exceptions that may contain a secret.
  } finally {
    await cleanup();
  }
  console.log(passed ? 'RESULT | 17/17 numbered scenarios PASS; 7/7 additional checks PASS' :
    'RESULT | FAIL; failed check(s): ' + failures.join(', ') + '. Dependent checks not run.');
  process.exitCode = passed ? 0 : 1;
})();