import React, { lazy, Suspense, useEffect, useState } from 'react';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';

const AdminApp = lazy(() => import('./AdminApp.tsx'));

const ADMIN_ROUTE_PATTERN = /^\/admin(\/|$|\.html)/i;

export function isAdminRoutePath(pathname: string): boolean {
  return ADMIN_ROUTE_PATTERN.test(pathname);
}

function AdminLoadingFallback() {
  return (
    <div className="min-h-screen bg-[#06090c] text-white flex items-center justify-center">
      <div className="flex flex-col items-center gap-3">
        <div className="w-8 h-8 rounded-full border-2 border-[#14d8b4]/30 border-t-[#14d8b4] animate-spin" />
        <p className="text-xs font-semibold tracking-wider uppercase text-slate-300">
          Loading Admin Portal...
        </p>
      </div>
    </div>
  );
}

export default function AppRouter() {
  const [pathname, setPathname] = useState(() =>
    typeof window !== 'undefined' ? window.location.pathname : '/'
  );

  useEffect(() => {
    const handlePopState = () => {
      setPathname(window.location.pathname);
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const isAdmin = isAdminRoutePath(pathname);

  useEffect(() => {
    if (!isAdmin) return;
    document.body.className =
      'bg-[#06090c] text-white antialiased selection:bg-[#0c8c84] selection:text-white';
    let robotsMeta = document.querySelector('meta[name="robots"]');
    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.setAttribute('name', 'robots');
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', 'noindex, nofollow');
  }, [isAdmin]);

  if (isAdmin) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<AdminLoadingFallback />}>
          <AdminApp />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <App />
    </ErrorBoundary>
  );
}
