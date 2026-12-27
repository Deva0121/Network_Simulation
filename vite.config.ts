import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import { viteSingleFile } from 'vite-plugin-singlefile'
// One self-contained index.html: opens with a double-click and hosts anywhere.
export default defineConfig({ base: './', plugins: [react(), viteSingleFile()], build: { chunkSizeWarningLimit: 4000 } })
