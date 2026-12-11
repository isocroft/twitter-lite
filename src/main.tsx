import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { AppProviders } from './app/AppProviders';
import { installMockServer } from './shared/api/mock/mockServer';

import './shared/styles/global.css';
import './shared/styles/utilities.css';
import './features/posts/styles/posts.css';

/* @INFO: no-op unless VITE_DEV_ENV_PATCH=on (then every HTTP call is answered in the browser) */
installMockServer();

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>
);
