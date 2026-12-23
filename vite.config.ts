import path from 'node:path';
import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const PASTA_TELA = path.resolve(import.meta.dirname, 'frontend');

export default defineConfig(({ mode }) => {
  // frontend/.env (opcional, só no `npm run dev`). Variáveis JARVIS_ não chegam ao código da tela.
  const env = loadEnv(mode, PASTA_TELA, 'JARVIS_');
  const porta = Number(env.JARVIS_PORTA_TELA) || 5173;
  return {
    root: 'frontend',
    base: './',
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: porta,
      strictPort: true,
    },
    build: {
      outDir: '../dist/frontend',
      emptyOutDir: true,
    },
  };
});
