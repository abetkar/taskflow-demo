const base = (import.meta.env.VITE_API_URL || 'http://localhost:8787').replace(/\/+$/, '');
async function request(path, method = 'GET', data) {
  const options = {method, cache: 'no-store'};
  if (data !== undefined) {
    options.headers = {'Content-Type': 'application/json'};
    options.body = JSON.stringify(data);
  }
  let response;
  try { response = await fetch(base + '/api' + path, options); }
  catch { throw new Error('Не вдалося підключитися до сервера. Перевірте запуск Worker на порту 8787.'); }
  if (response.status === 204) return null;
  let payload;
  try { payload = await response.json(); } catch { throw new Error('Некоректна відповідь сервера (HTTP ' + response.status + ').'); }
  if (!response.ok) throw new Error(payload.error || 'HTTP ' + response.status);
  return payload;
}
function resource(name) {
  const path = '/' + name;
  const item = id => path + '/' + encodeURIComponent(id);
  return {
    list: async (query = {}) => {
      const params = new URLSearchParams(Object.entries(query).filter(([, v]) => v !== '' && v != null));
      return (await request(path + (params.size ? '?' + params : ''))).data;
    },
    get: async id => (await request(item(id))).data,
    create: async data => (await request(path, 'POST', data)).data,
    update: async (id, data) => (await request(item(id), 'PUT', data)).data,
    remove: id => request(item(id), 'DELETE'),
  };
}
export const projectsApi = resource('projects');
export const tasksApi = resource('tasks');
export const statisticsApi = async () => (await request('/statistics')).data;
