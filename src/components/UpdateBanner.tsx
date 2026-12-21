/**
 * Service-worker update prompt. A new app version waits until the user taps
 * "update" so a card they are reading is never yanked away. Learning data in
 * IndexedDB is untouched by updates.
 */
import { useEffect, useState } from 'react';
import { useApp } from '../state/app';

type Updater = (reload?: boolean) => Promise<void>;

export function UpdateBanner() {
  const { t } = useApp();
  const [update, setUpdate] = useState<Updater | null>(null);
  useEffect(() => {
    if (import.meta.env.DEV) return;
    let cancelled = false;
    import('virtual:pwa-register').then(({ registerSW }) => {
      const u = registerSW({
        immediate: true,
        onNeedRefresh() {
          if (!cancelled) setUpdate(() => u);
        },
        onRegisteredSW(_url, reg) {
          // check for updates when the app comes back to the foreground
          if (reg) document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && reg.update());
        },
      });
    });
    return () => {
      cancelled = true;
    };
  }, []);
  if (!update) return null;
  return (
    <div className="fixed inset-x-0 bottom-[calc(env(safe-area-inset-bottom)+4.25rem)] z-50 flex justify-center px-4">
      <div className="flex items-center gap-3 rounded-full bg-ink py-2 pr-2 pl-4 text-sm text-paper shadow-lg">
        {t('settings.update')}
        <button type="button" onClick={() => update(true)} className="rounded-full bg-paper px-3 py-1 font-medium text-ink">
          {t('settings.updateNow')}
        </button>
      </div>
    </div>
  );
}
