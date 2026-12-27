import '@fontsource/barlow/latin-400.css'
import '@fontsource/barlow/latin-600.css'
import '@fontsource/barlow-semi-condensed/latin-600.css'
import '@fontsource/red-hat-mono/latin-400.css'
import '@fontsource/red-hat-mono/latin-600.css'
import './style.css'
import { createRoot } from 'react-dom/client'
import { App } from './ui/App'
createRoot(document.getElementById('root')!).render(<App />)
