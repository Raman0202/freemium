import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import './styles.css'
import './motion.css'
import './mobile/mobile.css'
import './vidyut.css'
import './ies.css'
import './access.css'
import './home.css'
import { App } from './App.tsx'

// In a frame of another site a click could be stolen, so the built app only shows a link there.
const framed = import.meta.env.PROD && self !== top
createRoot(document.getElementById('root')!).render(framed ? <a className="btn btn-primary" href={location.href} target="_blank" rel="noreferrer">Open GNAi</a> : <App />)
