import { createRoot } from 'react-dom/client';
import { StoreProvider } from './state/StoreProvider.jsx';
import { CloudProvider } from './state/cloud.jsx';
import App from './app/App.jsx';
import ErrorBoundary from './app/ErrorBoundary.jsx';
import { startUpdates } from './app/updates.js';
import './index.css';
import { ToastProvider, ConfirmProvider } from './ui/index.js';

// Demande au navigateur de ne pas effacer les données locales (important sur mobile).
navigator.storage?.persist?.().catch(() => {});

startUpdates();

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <ToastProvider>
        <ConfirmProvider>
          <CloudProvider>
            <App />
          </CloudProvider>
        </ConfirmProvider>
      </ToastProvider>
    </StoreProvider>
  </ErrorBoundary>
);
