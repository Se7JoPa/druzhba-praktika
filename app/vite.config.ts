import { fileURLToPath } from 'node:url';
import { defineConfig, loadEnv } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => {
  const root = fileURLToPath(new URL('../', import.meta.url));
  const env = loadEnv(mode, root, '');
  const proxy = { '/api': `http://127.0.0.1:${process.env.API_PORT || env.API_PORT || 3000}` };
  return {
    plugins: [vue()],
    server: { proxy, strictPort: true },
    preview: { proxy },
  };
});
