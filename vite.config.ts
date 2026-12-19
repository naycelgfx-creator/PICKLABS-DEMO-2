import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'


// https://vite.dev/config/
export default defineConfig(({mode})=>({
  base: '/',
  plugins: [
    react(),
  ],
  server: {
    host: mode==='local-research'?'127.0.0.1':true,
    ...(mode==='local-research'?{proxy:{'/local-research':{target:'http://127.0.0.1:8765',rewrite:(path:string)=>path.replace(/^\/local-research/,''),timeout:160000,proxyTimeout:160000}}}:{}),
  },
  build: {
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('player_db.json')) {
            return 'data-player-db';
          }
        }
      },
    },
  },
}))
