import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './motion.css'
import App from './App.tsx'

// Freeze even CSS compositor animations while the document is not visible.
const syncMotionVisibility=()=>document.documentElement.toggleAttribute('data-motion-hidden',document.hidden)
syncMotionVisibility()
document.addEventListener('visibilitychange',syncMotionVisibility)
if(import.meta.hot) import.meta.hot.dispose(()=>document.removeEventListener('visibilitychange',syncMotionVisibility))

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
