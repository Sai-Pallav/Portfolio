import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './styles/fonts.css'
import './index.css'
import './styles/themes.css'
import './styles/animations.css'
import App from './App.jsx'
import { ThemeProvider } from '@/context/ThemeContext'

// Filter only the upstream development warning, including across hot reloads.
if (import.meta.env.DEV) {
  const filterKey = Symbol.for('portfolio.clockWarningFilter')
  const originalWarn = console.warn
  if (!originalWarn[filterKey]) {
    const warn = (...args) => {
      if (typeof args[0] === 'string' && args[0].includes('Clock: This module has been deprecated')) return
      originalWarn.apply(console, args)
    }
    warn[filterKey] = true
    console.warn = warn
    import.meta.hot?.dispose(() => {
      if (console.warn === warn) console.warn = originalWarn
    })
  }
}

const root = document.getElementById('root')
if (!root) throw new Error('Missing #root element')

createRoot(root).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
