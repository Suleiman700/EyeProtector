import React from 'react'
import { createRoot } from 'react-dom/client'
import { WarningScreen } from './WarningScreen'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <WarningScreen />
  </React.StrictMode>
)
