import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://shivatyagi.vercel.app',
  // The home page is v5; the 3D room lives at /room. Keep old links working.
  redirects: {
    '/v3': '/room',
    '/v5': '/',
  },
});
