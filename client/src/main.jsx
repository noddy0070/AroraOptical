import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import './index.css'
import {store} from "./redux/store";
import {Provider} from "react-redux";
import AuthProvider from './providers/AuthProvider.jsx';

// After a deploy, an open tab may ask for a page file that no longer exists: reload to get the
// new version. The timestamp stops a reload loop if the file is missing for another reason.
window.addEventListener('vite:preloadError', () => {
  const last = Number(sessionStorage.getItem('reloaded-for-update') || 0);
  if (Date.now() - last < 30_000) return;
  sessionStorage.setItem('reloaded-for-update', String(Date.now()));
  window.location.reload();
});

createRoot(document.getElementById('root')).render(
  <Provider store={store}>
    <AuthProvider>
      <App />
    </AuthProvider>
  </Provider>,
)
