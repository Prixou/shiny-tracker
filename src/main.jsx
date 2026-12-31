// En premier : la proposition d'installation du navigateur peut arriver avant l'affichage.
import './lib/installPrompt.js';
import { createRoot } from 'react-dom/client';
import { StoreProvider } from './state/StoreProvider.jsx';
import { CloudProvider } from './state/cloud.jsx';
import App from './app/App.jsx';
import ErrorBoundary from './app/ErrorBoundary.jsx';
import { takeStart } from './app/navigation.js';
import { startUpdates } from './app/updates.js';
import './index.css';
import { ToastProvider, ConfirmProvider } from './ui/index.js';

// Demande au navigateur de ne pas effacer les données locales (important sur mobile).
navigator.storage?.persist?.().catch(() => {});

startUpdates();
const start = takeStart();

createRoot(document.getElementById('root')).render(
  <ErrorBoundary>
    <StoreProvider>
      <ToastProvider>
        <ConfirmProvider>
          <CloudProvider>
            <App start={start} />
          </CloudProvider>
        </ConfirmProvider>
      </ToastProvider>
    </StoreProvider>
  </ErrorBoundary>
);
