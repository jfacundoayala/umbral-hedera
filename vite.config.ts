import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// WalletConnect espera `global` como en Node.
export default defineConfig({
  plugins: [react()],
  define: { global: 'globalThis' },
})
