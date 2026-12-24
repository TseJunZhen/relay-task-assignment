import React from 'react'
import { createRoot } from 'react-dom/client'
import { Provider } from 'react-redux'
import '@fontsource-variable/inter'
import { makeStore } from './api'
import App from './App'
import './styles.css'

const store = makeStore()
createRoot(document.getElementById('root')).render(
  <React.StrictMode><Provider store={store}><App /></Provider></React.StrictMode>,
)
