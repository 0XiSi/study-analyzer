'use client';

import { useEffect } from 'react';

export default function OfflineSupport() {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      void navigator.serviceWorker.register('/sw.js').catch((error: unknown) => {
        console.error('Offline support could not be registered:', error);
      });
    }

    const handleOfflineNavigation = (event: MouseEvent) => {
      if (navigator.onLine || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const target = event.target;
      if (!(target instanceof Element)) return;
      const anchor = target.closest('a[href]');
      if (!(anchor instanceof HTMLAnchorElement)) return;
      if (anchor.origin !== window.location.origin || anchor.target === '_blank') return;

      event.preventDefault();
      window.location.assign(anchor.href);
    };

    document.addEventListener('click', handleOfflineNavigation);
    return () => document.removeEventListener('click', handleOfflineNavigation);
  }, []);

  return null;
}
