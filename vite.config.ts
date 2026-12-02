/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const rawBasePath = process.env.VITE_BASE_PATH?.trim();
const base = rawBasePath
  ? rawBasePath.endsWith('/')
    ? rawBasePath
    : `${rawBasePath}/`
  : './';

export default defineConfig({
  base,
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'node',
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
