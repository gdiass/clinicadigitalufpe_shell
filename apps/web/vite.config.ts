import { resolve } from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import { federation } from '@module-federation/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Em dev cada módulo roda na sua porta. Em produção tudo vem da mesma origem,
// em /<rota>/remoteEntry.js (roteado pelo Traefik).
const remoteModules = [
  { name: 'schedulesMfe', route: 'schedules', port: 5174 },
  { name: 'suppliesMfe', route: 'supplies', port: 5175 },
  { name: 'bpaMfe', route: 'bpa', port: 5176 },
  { name: 'analyticsMfe', route: 'analytics', port: 5177 },
  { name: 'recordsMfe', route: 'records', port: 5178 },
  { name: 'templatesMfe', route: 'templates', port: 5180 },
  { name: 'telehealthMfe', route: 'telehealth', port: 5181 },
  { name: 'tasksMfe', route: 'tasks', port: 5179 },
];

const moduleApiProxy = Object.fromEntries(
  remoteModules.map(({ route, port }) => [
    `/api/v1/${route}`,
    {
      target: `http://localhost:${port}`,
      rewrite: (path: string) =>
        route === 'tasks'
          ? path
          : path.replace(`/api/v1/${route}`, '/api/v1'),
      changeOrigin: true,
      secure: false,
    },
  ]),
);

export default defineConfig(({ command }) => ({
  base: '/',
  appType: 'spa',
  plugins: [
    tailwindcss(),
    react(),
    federation({
      name: 'appstartHost',
      remotes: Object.fromEntries(
        remoteModules.map(({ name, route, port }) => [
          name,
          {
            type: 'module',
            name,
            entry: command === 'serve' ? `http://localhost:${port}/remoteEntry.js` : `/${route}/remoteEntry.js`,
            entryGlobalName: name,
            shareScope: 'default',
          },
        ]),
      ),
      shared: {
        react: { singleton: true },
        'react-dom': { singleton: true },
      },
    }),
  ],
  resolve: {
    alias: {
      '@': resolve(import.meta.dirname, './src'),
    },
  },
  server: {
    port: 5173,
    proxy: {
      // Específicos primeiro: chamadas de cada módulo vão para a API dele.
      ...moduleApiProxy,
      // Genérico: auth, login etc. ficam na API do shell.
      '/api': {
        target: process.env.API_BASE_URL || 'http://localhost:3000',
        changeOrigin: true,
        secure: false,
      },
      '/health': {
        target: process.env.API_BASE_URL || 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
}));
