import { createRoot } from 'react-dom/client';
import { ErrorBoundary } from './components/ErrorBoundary';
import App from './App.tsx';
import './index.css';

// Activate non-render-blocking Google Fonts stylesheet without inline event handlers (CSP-safe)
const gfontsLink = document.getElementById('wp-gfonts') as HTMLLinkElement | null;
if (gfontsLink && gfontsLink.media === 'print') {
  gfontsLink.media = 'all';
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
