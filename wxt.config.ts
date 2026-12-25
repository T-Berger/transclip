import { chromium } from '@playwright/test'
import tailwindcss from '@tailwindcss/vite'
import { defineConfig } from 'wxt'

import product from './starter.config.json'

export default defineConfig({
  srcDir: 'src',
  imports: false,
  modules: ['@wxt-dev/module-react'],
  targetBrowsers: ['chrome'],
  manifestVersion: 3,
  manifest: {
    name: product.title,
    short_name: product.name,
    description: product.description,

    permissions: ['storage'],
    action: {},
  },
  vite: () => ({ plugins: [tailwindcss()] }),
  webExt: {
    binaries: { chrome: chromium.executablePath() },
    keepProfileChanges: false,
    disabled: process.env.npm_lifecycle_event === 'watch',
  },
})
