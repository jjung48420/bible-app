import { AppProvider, useApp, type Route } from './state/app';
import { Discover } from './pages/Discover';
import { Explore } from './pages/Explore';
import { Learning } from './pages/Learning';
import { Saved } from './pages/Saved';
import { DetailStack } from './components/DetailSheet';
import { IconBookmark, IconChart, IconCompass, IconGrid } from './components/Icons';
import { UpdateBanner } from './components/UpdateBanner';

const TABS: { tab: Route['tab']; hash: string; icon: (p: { className?: string }) => React.ReactNode; key: 'nav.discover' | 'nav.explore' | 'nav.learning' | 'nav.saved' }[] = [
  { tab: 'discover', hash: '#/', icon: IconCompass, key: 'nav.discover' },
  { tab: 'explore', hash: '#/explore', icon: IconGrid, key: 'nav.explore' },
  { tab: 'learning', hash: '#/learning', icon: IconChart, key: 'nav.learning' },
  { tab: 'saved', hash: '#/saved', icon: IconBookmark, key: 'nav.saved' },
];

function BottomNav() {
  const { route, navigate, t } = useApp();
  return (
    <nav className="safe-bottom relative z-30 border-t border-line bg-paper" aria-label="Main">
      <div className="mx-auto flex max-w-xl">
        {TABS.map(({ tab, hash, icon: Icon, key }) => {
          const on = route.tab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => navigate(on && tab !== 'discover' ? hash : hash)}
              aria-current={on ? 'page' : undefined}
              className={`flex h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[0.68rem] transition-colors ${on ? 'text-ink' : 'text-muted'}`}
            >
              <Icon className="h-[22px] w-[22px]" />
              <span className={on ? 'font-semibold' : ''}>{t(key)}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}

function Shell() {
  const { ready, error, route, online, t } = useApp();
  if (error)
    return (
      <div className="grid h-full place-items-center px-8 text-center">
        <div>
          <p className="serif text-xl font-semibold">{online ? 'Something went wrong' : t('common.offline')}</p>
          <p className="mt-2 text-sm text-muted">{error}</p>
          <button type="button" onClick={() => location.reload()} className="mt-5 rounded-full border border-line px-5 py-2 text-sm">
            ↻
          </button>
        </div>
      </div>
    );
  if (!ready)
    return (
      <div className="grid h-full place-items-center">
        <div className="h-1 w-24 overflow-hidden rounded bg-paper-2">
          <div className="h-full w-1/3 animate-pulse rounded bg-accent" />
        </div>
      </div>
    );
  return (
    <div className="flex h-full flex-col">
      <main className="relative min-h-0 flex-1">
        {/* the feed stays mounted so its position survives tab switches */}
        <div className={`absolute inset-0 ${route.tab === 'discover' ? '' : 'invisible'}`} aria-hidden={route.tab !== 'discover'}>
          <Discover visible={route.tab === 'discover'} />
        </div>
        {route.tab === 'explore' && <div className="absolute inset-0"><Explore /></div>}
        {route.tab === 'learning' && <div className="absolute inset-0"><Learning /></div>}
        {route.tab === 'saved' && <div className="absolute inset-0"><Saved /></div>}
        {!online && <div className="pointer-events-none absolute top-[calc(env(safe-area-inset-top)+0.5rem)] left-1/2 z-20 -translate-x-1/2 rounded-full bg-ink px-3 py-1 text-xs text-paper">{t('common.offline')}</div>}
      </main>
      <BottomNav />
      <DetailStack />
      <UpdateBanner />
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
