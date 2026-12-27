import { handleApi } from './d1-api.js';
import legacy from './legacy-api.js';

export default {
  async fetch(request, env, ctx) {
    const path = new URL(request.url).pathname;
    if (/^\/api\/(?:health|projects|tasks|statistics|stats)(?:\/|$)/.test(path) || request.method === 'OPTIONS')
      return handleApi(request, env, legacy);
    return legacy.fetch(request, env, ctx);
  },
};
