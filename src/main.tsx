import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { SettingsProvider } from './context/SettingsContext'
import { HardwareProvider } from './context/HardwareContext'
import { VideoProvider } from './context/VideoContext'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <SettingsProvider>
      <HardwareProvider>
        <VideoProvider>
          <App />
        </VideoProvider>
      </HardwareProvider>
    </SettingsProvider>
  </StrictMode>,
)

