// Клієнт навчального HTTP API.
const API_BASE_URL = (import.meta.env.VITE_TASKFLOW_API_URL || 'http://localhost:8787')
  .replace(/\/+$/, '')

async function apiRequest(path, options = {}) {
  const { timeout = 10000, ...requestOptions } = options
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...requestOptions,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        ...(requestOptions.body ? { 'Content-Type': 'application/json' } : {}),
        ...requestOptions.headers,
      },
    })

    const data = await response.json().catch(() => null)
    if (controller.signal.aborted) {
      throw new DOMException('Timeout', 'AbortError')
    }
    if (!response.ok) {
      const error = new Error(data?.message || data?.error || 'Помилка API')
      error.status = response.status
      error.details = data
      throw error
    }
    return data
  } catch (error) {
    if (controller.signal.aborted) {
      const timeoutError = new Error('Перевищено час очікування відповіді API.')
      timeoutError.code = 'TIMEOUT'
      throw timeoutError
    }
    throw error
  } finally {
    clearTimeout(timer)
  }
}

export function getHealth(options = {}) {
  return apiRequest('/api/health', options)
}

export function getTasks({ status = '', search = '', priority = '', limit, offset, timeout } = {}) {
  const params = new URLSearchParams()
  if (status) params.set('status', status)
  if (search) params.set('q', search)
  if (priority) params.set('priority', priority)
  if (limit !== undefined) params.set('limit', String(limit))
  if (offset !== undefined) params.set('offset', String(offset))

  const query = params.toString()
  return apiRequest(`/api/tasks${query ? `?${query}` : ''}`, { timeout })
}

export function getTask(id, options = {}) {
  return apiRequest(`/api/tasks/${encodeURIComponent(id)}`, options)
}

export function validateTask(task, options = {}) {
  return apiRequest('/api/tasks/validate', {
    ...options,
    method: 'POST',
    body: JSON.stringify(task),
  })
}

export function getStats(options = {}) {
  return apiRequest('/api/stats', options)
}
