import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import { ItemsProvider } from './context/ItemsContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <AuthProvider>
        <ItemsProvider>
          <App />
        </ItemsProvider>
        <Toaster
          position="top-center"
          toastOptions={{
            style: { fontFamily: 'Cairo, sans-serif', direction: 'rtl' },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>
)
