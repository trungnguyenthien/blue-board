import { useCallback, useEffect, useRef, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface NavigatorStandalone extends Navigator {
  standalone?: boolean;
}

export function usePwa() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as NavigatorStandalone).standalone === true
    );
  });
  const [isIOS] = useState<boolean>(() => {
    if (typeof navigator === 'undefined') return false;
    return (
      /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
    );
  });
  const [updateReady, setUpdateReady] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [showIosModal, setShowIosModal] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);

  const registrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const snackbarTimerRef = useRef<number | null>(null);

  const showSnackbar = useCallback((message: string, durationMs = 4000) => {
    setSnackbarMessage(message);
    if (snackbarTimerRef.current !== null) {
      window.clearTimeout(snackbarTimerRef.current);
    }
    snackbarTimerRef.current = window.setTimeout(() => {
      setSnackbarMessage(null);
      snackbarTimerRef.current = null;
    }, durationMs);
  }, []);

  useEffect(() => {
    return () => {
      if (snackbarTimerRef.current !== null) {
        window.clearTimeout(snackbarTimerRef.current);
      }
    };
  }, []);

  // Track standalone display-mode changes
  useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    const handleChange = (e: MediaQueryListEvent) => setIsStandalone(e.matches);
    mq.addEventListener('change', handleChange);
    return () => mq.removeEventListener('change', handleChange);
  }, []);

  // Listen for beforeinstallprompt and appinstalled
  useEffect(() => {
    const onBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const onAppInstalled = () => {
      setDeferredPrompt(null);
      setIsStandalone(true);
      showSnackbar('Cài đặt ứng dụng thành công!');
    };

    window.addEventListener('beforeinstallprompt', onBeforeInstallPrompt);
    window.addEventListener('appinstalled', onAppInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onBeforeInstallPrompt);
      window.removeEventListener('appinstalled', onAppInstalled);
    };
  }, [showSnackbar]);

  // Register Service Worker in production with explicit relative scope './'
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;

    let cancelled = false;
    let updateFoundCleanup: (() => void) | null = null;

    const notifyUpdateReady = () => {
      if (cancelled) return;
      setUpdateReady(true);
      showSnackbar("Đã có bản cập nhật mới! Nhấn 'Có bản mới' để áp dụng.", 6000);
    };

    navigator.serviceWorker
      .register('./sw.js', { scope: './' })
      .then((registration) => {
        if (cancelled) return;
        registrationRef.current = registration;

        if (registration.waiting) {
          notifyUpdateReady();
        }

        const onUpdateFound = () => {
          const installing = registration.installing;
          if (!installing) return;

          const onStateChange = () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              notifyUpdateReady();
            }
          };

          installing.addEventListener('statechange', onStateChange);
        };

        registration.addEventListener('updatefound', onUpdateFound);
        updateFoundCleanup = () => {
          registration.removeEventListener('updatefound', onUpdateFound);
        };
      })
      .catch((err) => {
        console.error('Service Worker registration failed:', err);
      });

    return () => {
      cancelled = true;
      updateFoundCleanup?.();
    };
  }, [showSnackbar]);

  const canInstall = !isStandalone && (deferredPrompt !== null || isIOS);

  const handleInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      await deferredPrompt.userChoice;
      setDeferredPrompt(null);
      return;
    }

    if (isIOS && !isStandalone) {
      setShowIosModal(true);
    }
  }, [deferredPrompt, isIOS, isStandalone]);

  const closeIosModal = useCallback(() => {
    setShowIosModal(false);
  }, []);

  const handleForceUpdate = useCallback(async () => {
    if (isUpdating) return;

    if (!navigator.onLine) {
      showSnackbar('Không thể cập nhật khi đang offline.');
      return;
    }

    setIsUpdating(true);
    try {
      const reg =
        registrationRef.current ??
        ('serviceWorker' in navigator
          ? await navigator.serviceWorker.getRegistration('./')
          : undefined);

      if (reg) {
        try {
          await reg.update();
        } catch {
          // Proceed with cache clearing & unregister
        }
        if (reg.waiting) {
          reg.waiting.postMessage({ action: 'skipWaiting' });
        }
      }

      if ('caches' in window) {
        const cacheKeys = await caches.keys();
        await Promise.all(cacheKeys.map((key) => caches.delete(key)));
      }

      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(
          registrations
            .filter((r) => window.location.href.startsWith(r.scope))
            .map((r) => r.unregister())
        );
      }

      window.location.href = `${window.location.pathname}?forceUpdate=${Date.now()}`;
    } catch {
      setIsUpdating(false);
      showSnackbar('Không thể cập nhật ứng dụng. Vui lòng thử lại.');
    }
  }, [isUpdating, showSnackbar]);

  return {
    isStandalone,
    isIOS,
    canInstall,
    updateReady,
    isUpdating,
    showIosModal,
    snackbarMessage,
    handleInstall,
    closeIosModal,
    handleForceUpdate,
  };
}
