import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import ErrorBoundary from './components/ErrorBoundary';
import './index.css';

if (typeof window !== 'undefined') {
  const isIsolatedWebKitExtensionError = (err: unknown, filename?: string): boolean => {
    if (typeof filename === 'string' && filename.includes('webkit-masked-url://')) {
      return true;
    }
    const origin = window.location?.origin || '';
    const sourceUrl =
      err && typeof err === 'object' && typeof (err as { sourceURL?: unknown }).sourceURL === 'string'
        ? (err as { sourceURL: string }).sourceURL
        : '';
    if (sourceUrl.includes('webkit-masked-url://')) {
      return !origin || !sourceUrl.includes(origin);
    }
    const stack =
      err && typeof err === 'object' && typeof (err as { stack?: unknown }).stack === 'string'
        ? (err as { stack: string }).stack
        : '';
    if (!stack.includes('webkit-masked-url://')) {
      return false;
    }
    if (origin && stack.includes(origin)) {
      return false;
    }
    return true;
  };

  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      if (isIsolatedWebKitExtensionError(event.error, event.filename)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );

  window.addEventListener(
    'unhandledrejection',
    (event: PromiseRejectionEvent) => {
      if (isIsolatedWebKitExtensionError(event.reason)) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  </React.StrictMode>
);
