import { defineConfig } from 'vite'
export default defineConfig({
  build: {target:'es2022', chunkSizeWarningLimit:1600},
  server: {proxy: {'/api':'http://127.0.0.1:2567', '/socket':{target:'ws://127.0.0.1:2567',ws:true}}}
})
