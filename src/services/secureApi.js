const key = 'taskflow.session';

export const session = {
  get: () => sessionStorage.getItem(key),
  set: token => sessionStorage.setItem(key, token),
  clear: () => sessionStorage.removeItem(key),
};

export async function api(path, method = 'GET', data) {
  const token = session.get();
  const response = await fetch(`/api${path}`, {
    method,
    cache: 'no-store',
    headers: {
      Accept: 'application/json',
      ...(data !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    ...(data !== undefined ? { body: JSON.stringify(data) } : {}),
  });
  let result;
  try { result = await response.json(); }
  catch { result = {}; }
  if (!response.ok) {
    const error = new Error(result.error ?? 'Request failed');
    error.status = response.status;
    if (response.status === 401 && token && token === session.get() &&
        !path.startsWith('/auth/login') && !path.startsWith('/auth/register') &&
        path !== '/auth/logout') {
      session.clear();
      window.dispatchEvent(new Event('taskflow:unauthorized'));
    }
    throw error;
  }
  return result;
}
