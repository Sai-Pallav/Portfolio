import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  assetsInclude: ['**/*.glb'],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  build: {
    minify: 'oxc',
    rolldownOptions: {
      output: {
        minify: { compress: { dropConsole: true, dropDebugger: true } },
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            { name: 'three-core', test: /[\\/]three[\\/]build[\\/]three\.core\.js$/, priority: 30 },
            { name: 'three-renderer', test: /[\\/](three|three-stdlib)[\\/]/, priority: 25, maxSize: 475000 },
            { name: 'three-integration', test: /[\\/](@react-three|meshline|@dimforge|postprocessing)[\\/]/, priority: 20, maxSize: 475000 },
            { name: 'r3f-helpers', test: /[\\/]node_modules[\\/](react-use-measure|zustand|its-fine|suspend-react|use-sync-external-store)[\\/]/, priority: 20 },
            { name: 'motion-vendor', test: /[\\/](framer-motion|motion-dom|motion-utils|gsap|lenis)[\\/]/, priority: 10 },
            { name: 'react-vendor', test: /[\\/](react|react-dom|scheduler)[\\/]/, priority: 10 },
            { name: 'vendor', test: /[\\/]node_modules[\\/]/, priority: 0 },
          ],
        },
      }
    },
  },
})
