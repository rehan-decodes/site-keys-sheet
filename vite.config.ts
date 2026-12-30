import { defineConfig } from 'vitest/config';

// Added to the built page only: the dev server needs a socket for live reload.
// connect-src has to allow any https address, because every domain ending has its own registry
// and the list of registries is read live. Everything else is locked to this page.
const POLICY = [
  "default-src 'self'",
  "connect-src 'self' https:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

export default defineConfig({
  base: '/site-keys-sheet/',
  build: { target: 'es2023', assetsInlineLimit: 0, modulePreload: { polyfill: false } },
  plugins: [
    {
      name: 'content-security-policy',
      apply: 'build',
      transformIndexHtml: () => [{ tag: 'meta', attrs: { 'http-equiv': 'Content-Security-Policy', content: POLICY }, injectTo: 'head-prepend' }],
    },
  ],
  test: { include: ['tests/**/*.test.ts'], testTimeout: 30_000 },
});
