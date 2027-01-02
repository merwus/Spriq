import { retainFirstOfflineVisit } from './services/firstOfflineVisit'
import { StrictMode, lazy, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './motion.css'
import App from './App.tsx'
import { initializeMotionPreference } from './services/motionPreference'

if (import.meta.env.PROD) retainFirstOfflineVisit()

// Resolve the site preference before the first React render. The OS is never changed.
const disposeMotionPreference=initializeMotionPreference()

// Freeze even CSS compositor animations while the document is not visible.
const syncMotionVisibility=()=>document.documentElement.toggleAttribute('data-motion-hidden',document.hidden)
syncMotionVisibility()
document.addEventListener('visibilitychange',syncMotionVisibility)
if(import.meta.hot) import.meta.hot.dispose(()=>{document.removeEventListener('visibilitychange',syncMotionVisibility);disposeMotionPreference()})

const SharedPortfolio=lazy(()=>import('./features/portfolio/SharedPortfolio'))
const portfolioViewer=new URLSearchParams(location.search).get('view')==='portfolio'
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {portfolioViewer?<Suspense fallback={<p role="status">Открываем снимок…</p>}><SharedPortfolio/></Suspense>:<App/>}
  </StrictMode>,
)
