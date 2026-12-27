import assert from 'node:assert/strict'
import test from 'node:test'
import worker from '../src/index.js'

const base = 'http://localhost:8787'

function request(path, { method = 'GET', origin, body, rawBody } = {}) {
  const headers = new Headers()
  if (origin) headers.set('Origin', origin)
  if (body !== undefined) headers.set('Content-Type', 'application/json')
  if (rawBody !== undefined) headers.set('Content-Type', 'application/json')
  return worker.fetch(
    new Request(`${base}${path}`, {
      method,
      headers,
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      ...(rawBody !== undefined ? { body: rawBody } : {}),
    }),
  )
}

test('GET /api/health returns the service status', async () => {
  const response = await request('/api/health')
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { status: 'ok', service: 'taskflow-api' })
  assert.match(response.headers.get('content-type'), /application\/json; charset=utf-8/)
  assert.equal(response.headers.get('cache-control'), 'no-store')
})

test('GET /api/tasks returns three demo tasks', async () => {
  const response = await request('/api/tasks')
  assert.equal(response.status, 200)
  assert.equal((await response.json()).total, 3)
})

test('GET /api/tasks filters by status and search term', async () => {
  const done = await request('/api/tasks?status=done')
  assert.equal(done.status, 200)
  assert.equal((await done.json()).total, 1)

  const search = await request('/api/tasks?q=kanban')
  assert.equal(search.status, 200)
  assert.equal((await search.json()).total, 1)
})

test('unknown status filter returns 422', async () => {
  const response = await request('/api/tasks?status=invalid')
  assert.equal(response.status, 422)
  assert.ok((await response.json()).fields.status)
})

test('GET /api/tasks/1 returns the task and a missing ID returns 404', async () => {
  const found = await request('/api/tasks/1')
  assert.equal(found.status, 200)
  assert.equal((await found.json()).data.id, 1)

  const missing = await request('/api/tasks/999')
  assert.equal(missing.status, 404)
  assert.equal((await missing.json()).error, 'Not Found')
})

test('POST /api/tasks/validate accepts valid data without saving', async () => {
  const response = await request('/api/tasks/validate', {
    method: 'POST',
    body: { title: 'Перевірити HTTP API', status: 'todo', priority: 'high' },
  })
  assert.equal(response.status, 200)
  const result = await response.json()
  assert.equal(result.valid, true)
  assert.equal(result.normalized.description, '')
  const list = await request('/api/tasks')
  assert.equal((await list.json()).total, 3)
})

test('POST validation reports empty or overlong fields and invalid enums', async () => {
  const emptyTitle = await request('/api/tasks/validate', {
    method: 'POST',
    body: { title: '' },
  })
  assert.equal(emptyTitle.status, 422)
  assert.ok((await emptyTitle.json()).fields.title)

  const longTitle = await request('/api/tasks/validate', {
    method: 'POST',
    body: { title: 'x'.repeat(121) },
  })
  assert.equal(longTitle.status, 422)

  const longDescription = await request('/api/tasks/validate', {
    method: 'POST',
    body: { title: 'Завдання', description: 'x'.repeat(501) },
  })
  assert.equal(longDescription.status, 422)
  assert.ok((await longDescription.json()).fields.description)

  const invalidEnums = await request('/api/tasks/validate', {
    method: 'POST',
    body: { title: 'Завдання', status: 'unknown', priority: 'urgent' },
  })
  assert.equal(invalidEnums.status, 422)
  const fields = (await invalidEnums.json()).fields
  assert.ok(fields.status)
  assert.ok(fields.priority)
})

test('malformed JSON and non-object JSON return 400', async () => {
  const malformed = await request('/api/tasks/validate', {
    method: 'POST',
    rawBody: '{broken',
  })
  assert.equal(malformed.status, 400)

  const array = await request('/api/tasks/validate', {
    method: 'POST',
    body: ['not', 'an', 'object'],
  })
  assert.equal(array.status, 400)
})

test('unsupported methods and unknown routes return 405 and 404', async () => {
  const method = await request('/api/tasks', { method: 'DELETE' })
  assert.equal(method.status, 405)
  assert.equal(method.headers.get('allow'), 'GET, OPTIONS')

  const route = await request('/api/no-such-route')
  assert.equal(route.status, 404)
})

test('CORS preflight accepts local origins and rejects an unlisted origin', async () => {
  const allowed = await request('/api/tasks/validate', {
    method: 'OPTIONS',
    origin: 'http://localhost:5173',
  })
  assert.equal(allowed.status, 204)
  assert.equal(allowed.headers.get('access-control-allow-origin'), 'http://localhost:5173')
  assert.match(allowed.headers.get('access-control-allow-methods'), /POST/)
  assert.match(allowed.headers.get('access-control-allow-headers'), /Content-Type/)

  const denied = await request('/api/tasks/validate', {
    method: 'OPTIONS',
    origin: 'https://example.com',
  })
  assert.equal(denied.status, 403)
})
