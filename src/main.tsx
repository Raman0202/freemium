import { createRoot } from 'react-dom/client'
import '@fontsource/dm-sans/400.css'
import '@fontsource/dm-sans/500.css'
import '@fontsource/dm-sans/600.css'
import '@fontsource/plus-jakarta-sans/600.css'
import '@fontsource/plus-jakarta-sans/800.css'
import '@fontsource/jetbrains-mono/400.css'
import './styles.css'
import './mobile/mobile.css'
import './vidyut.css'
import './ies.css'
import { App } from './App.tsx'

createRoot(document.getElementById('root')!).render(<App />)
