import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { ClerkProvider } from '@clerk/react';
import '@fontsource-variable/geist';
import './styles.css';
import App from './App';
import { ClerkSessionProvider, SessionProvider } from './lib/SessionProvider';

const clerkKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

const appearance = { variables: { colorPrimary: '#0f5a45', fontFamily: 'inherit', borderRadius: '8px' } };

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      {clerkKey ? (
        <ClerkProvider publishableKey={clerkKey} afterSignOutUrl="/" appearance={appearance}>
          <ClerkSessionProvider><App /></ClerkSessionProvider>
        </ClerkProvider>
      ) : (
        <SessionProvider><App /></SessionProvider>
      )}
    </BrowserRouter>
  </StrictMode>,
);
