import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from './router'
import App from './App'
import { ToastProvider } from './components/Toast'
import { I18nProvider } from './i18n'
import '@fontsource-variable/nunito'
import '@fontsource/permanent-marker/400.css'
import './styles.css'
import './watchtrack-ui.css'
import './experience.css'
import './readability.css'
import './miru.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <I18nProvider>
      <BrowserRouter>
        <ToastProvider>
          <App />
        </ToastProvider>
      </BrowserRouter>
    </I18nProvider>
  </React.StrictMode>,
)
