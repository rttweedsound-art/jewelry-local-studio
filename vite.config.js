import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { handleLocalApiRequest } from './server/standaloneServer.mjs';

function localApiMiddlewarePlugin() {
  return {
    name: 'jewelry-local-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/local-api/')) {
          next();
          return;
        }
        handleLocalApiRequest(req, res).then((handled) => {
          if (!handled) next();
        });
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/local-api/')) {
          next();
          return;
        }
        handleLocalApiRequest(req, res).then((handled) => {
          if (!handled) next();
        });
      });
    },
  };
}

export default defineConfig({
  base: './',
  plugins: [react(), localApiMiddlewarePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
  },
  preview: {
    host: '127.0.0.1',
    port: 5175,
    strictPort: true,
  },
});
