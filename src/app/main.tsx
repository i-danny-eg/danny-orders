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
    const mode = authRoot.dataset.mode === 'signup' ? 'signup' : 'login';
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
