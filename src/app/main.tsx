import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import AuthPage from './AuthPage';

function boot() {
  const appRoot = document.getElementById('app-root');
  if (appRoot) {
    createRoot(appRoot).render(
      <StrictMode>
        <App />
      </StrictMode>
    );
    return;
  }

  const authRoot = document.getElementById('auth-root');
  if (authRoot) {
    const raw = authRoot.dataset.mode;
    const mode = raw === 'signup' || raw === 'forgot' || raw === 'reset' ? raw : 'login';
    createRoot(authRoot).render(
      <StrictMode>
        <AuthPage mode={mode} />
      </StrictMode>
    );
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
