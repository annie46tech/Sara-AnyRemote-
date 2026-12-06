import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { applyThemeClass, getInitialTheme } from './context/ThemeContext';
import './index.css';

// Apply theme class synchronously before render without inline HTML scripts (strict CSP)
applyThemeClass(getInitialTheme());

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
