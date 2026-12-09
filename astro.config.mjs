import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://shivatyagi.vercel.app',
  // The 3D room moved from /v3 to the home page; keep old links working.
  redirects: {
    '/v3': '/',
  },
});
