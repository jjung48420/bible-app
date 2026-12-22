import { useEffect, useMemo, useRef, useState } from 'react';
import type { SourceDef } from '../schema/content';
import { useApp } from '../state/app';
import { PageHeader } from './Explore';
import { LangSwitch } from '../components/LangSwitch';
import { tagLabel } from '../i18n/tags';
import { exportBackup, importBackup, type ThemePref } from '../storage/db';
import { loadSources, offlineUrls } from '../data/api';
import { cachedCount, downloadAll, requestPersistence, type DownloadProgress } from '../lib/offline';
import { APP_NAME } from '../config';

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-4 border-b border-line py-3.5 last:border-b-0">
      <div className="min-w-0 flex-1">
        <div className="text-[0.95rem] text-ink">{label}</div>
        {hint && <div className="mt-0.5 text-xs leading-5 text-muted">{hint}</div>}
      </div>
      <div className="shrink-0">{children}</div>
    </div>
  );
}

function Segmented<T extends string | number>({ value, options, onChange }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex rounded-full bg-paper-2 p-0.5">
      {options.map((o) => (
        <button key={String(o.v)} type="button" aria-pressed={value === o.v} onClick={() => onChange(o.v)} className={`rounded-full px-3 py-1.5 text-sm ${value === o.v ? 'bg-paper text-ink shadow-sm' : 'text-muted'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className={`relative h-7 w-12 rounded-full transition-colors ${on ? 'bg-accent' : 'bg-line'}`}>
      <span className={`absolute top-0.5 left-0 h-6 w-6 rounded-full bg-paper shadow transition-transform ${on ? 'translate-x-5.5' : 'translate-x-0.5'}`} />
    </button>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-8">
      <h2 className="mb-1 text-[0.72rem] font-semibold uppercase tracking-[0.16em] text-muted">{title}</h2>
      <div>{children}</div>
    </section>
  );
}

export function Settings() {
  const { t, lang, settings, updateSettings, navigate, translations, translation, available, index, canon, manifest, reloadUserData } = useApp();
  const fileRef = useRef<HTMLInputElement>(null);
  const [msg, setMsg] = useState('');
  const [dl, setDl] = useState<DownloadProgress | null>(null);
  const [cached, setCached] = useState<number | null>(null);
  const [sources, setSources] = useState<SourceDef[]>([]);
  const urls = useMemo(() => offlineUrls(index, canon, translations.map((x) => x.id)), [index, canon, translations]);

  useEffect(() => {
    cachedCount(urls).then(setCached);
    loadSources().then(setSources, () => {});
  }, [urls]);

  const tags = useMemo(() => {
    const c = new Map<string, number>();
    for (const i of index) if (available(i.id)) for (const tag of i.tags) c.set(tag, (c.get(tag) ?? 0) + 1);
    return [...c.entries()].filter(([tag, n]) => n >= 2 && !['old-testament', 'new-testament'].includes(tag)).sort((a, b) => b[1] - a[1]).slice(0, 24).map(([tag]) => tag);
  }, [index, available]);

  const doExport = async () => {
    const data = await exportBackup();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bible-scroll-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  };
  const doImport = async (f: File) => {
    try {
      const r = await importBackup(JSON.parse(await f.text()));
      await reloadUserData();
      setMsg(`${t('settings.imported')}: ${r.progress} · ${r.bookmarks}`);
    } catch (e) {
      setMsg(`${t('settings.importFailed')}: ${(e as Error).message}`);
    }
  };
  const doDownload = async () => {
    void requestPersistence();
    setDl({ done: 0, total: urls.length, failed: 0 });
    await downloadAll(urls, setDl);
    setCached(await cachedCount(urls));
  };

  const ownTranslations = translations.filter((x) => x.lang === lang);
  const complete = cached !== null && cached >= urls.length * 0.97;

  return (
    <div className="h-full overflow-y-auto">
      <PageHeader title={t('settings.title')} onBack={() => navigate('#/learning')} />
      <div className="mx-auto max-w-2xl px-5 pb-28">
        <Group title={t('settings.language')}>
          <Row label={t('settings.language')} hint={t('settings.languageHint')}>
            <LangSwitch />
          </Row>
          <Row label={t('settings.translation')} hint={translation ? undefined : t('settings.noTranslation')}>
            {ownTranslations.length > 1 ? (
            <select value={translation?.id} onChange={(e) => updateSettings({ translation: e.target.value })} className="rounded-full border border-line bg-paper px-3 py-1.5 text-sm">
              {ownTranslations.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            ) : (
              <span className="text-sm text-muted">{translation?.name ?? '—'}</span>
            )}
          </Row>
        </Group>

        <Group title={t('settings.appearance')}>
          <Row label={t('settings.theme')}>
            <Segmented<ThemePref>
              value={settings.theme}
              options={[
                { v: 'system', label: t('settings.theme.system') },
                { v: 'light', label: t('settings.theme.light') },
                { v: 'dark', label: t('settings.theme.dark') },
              ]}
              onChange={(v) => updateSettings({ theme: v })}
            />
          </Row>
          <Row label={t('settings.textSize')}>
            <Segmented
              value={settings.textScale}
              options={[
                { v: 0.92, label: 'A−' },
                { v: 1, label: 'A' },
                { v: 1.12, label: 'A+' },
                { v: 1.25, label: 'A++' },
              ]}
              onChange={(v) => updateSettings({ textScale: v })}
            />
          </Row>
        </Group>

        <Group title={t('settings.content')}>
          {/* everything exists in English, so this only matters in Korean */}
          {lang !== 'en' && (
            <Row label={t('settings.otherLang')} hint={t('settings.otherLangHint')}>
              <Toggle label={t('settings.otherLang')} on={settings.includeOtherLang} onChange={(v) => updateSettings({ includeOtherLang: v })} />
            </Row>
          )}
          <Row label={t('settings.extracts')} hint={t('settings.extractsHint')}>
            <Toggle label={t('settings.extracts')} on={settings.includeExtracts} onChange={(v) => updateSettings({ includeExtracts: v })} />
          </Row>
          {tags.length > 0 && (
            <div className="py-3.5">
              <div className="text-[0.95rem] text-ink">{t('settings.interests')}</div>
              <div className="mt-0.5 text-xs text-muted">{t('settings.interestsHint')}</div>
              <div className="mt-3 flex flex-wrap gap-2">
                {tags.map((tag) => {
                  const on = settings.interests.includes(tag);
                  return (
                    <button
                      key={tag}
                      type="button"
                      aria-pressed={on}
                      onClick={() => updateSettings({ interests: on ? settings.interests.filter((x) => x !== tag) : [...settings.interests, tag] })}
                      className={`rounded-full border px-3 py-1 text-sm ${on ? 'border-accent bg-accent-soft text-accent' : 'border-line text-ink-2'}`}
                    >
                      #{tagLabel(tag, lang)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Group>

        <Group title={t('settings.offline')}>
          <Row label={complete ? t('settings.downloaded') : t('settings.download')} hint={t('settings.offlineHint')}>
            <button type="button" disabled={!!dl && dl.done < dl.total} onClick={doDownload} className="rounded-full bg-ink px-4 py-2 text-sm font-medium text-paper disabled:opacity-50">
              {dl && dl.done < dl.total ? `${Math.round((dl.done / dl.total) * 100)}%` : complete ? '✓' : cached ? t('settings.resume') : '↓'}
            </button>
          </Row>
          {cached !== null && (
            <p className="text-xs text-muted">
              {cached} / {urls.length} {dl?.failed ? `· ✖ ${dl.failed}` : ''}
            </p>
          )}
        </Group>

        <Group title={t('settings.data')}>
          <p className="py-2 text-xs leading-5 text-muted">{t('settings.dataHint')}</p>
          <div className="flex gap-2 py-2">
            <button type="button" onClick={doExport} className="flex-1 rounded-full border border-line py-2.5 text-sm active:bg-paper-2">
              {t('settings.export')}
            </button>
            <button type="button" onClick={() => fileRef.current?.click()} className="flex-1 rounded-full border border-line py-2.5 text-sm active:bg-paper-2">
              {t('settings.import')}
            </button>
            <input ref={fileRef} type="file" accept="application/json,.json" hidden onChange={(e) => e.target.files?.[0] && doImport(e.target.files[0])} />
          </div>
          {msg && <p className="text-sm text-ink-2">{msg}</p>}
        </Group>

        <Group title={t('settings.licenses')}>
          <div className="space-y-3 py-2 text-xs leading-5 text-muted">
            {sources.map((s) => (
              <p key={s.id}>
                <span className="font-medium text-ink-2">{s.title}</span> — {s.license}
                {s.attribution && <span className="block">{s.attribution}</span>}
                {s.perspective && <span className="block">{s.perspective}</span>}
              </p>
            ))}
          </div>
        </Group>

        <Group title={t('settings.about')}>
          <p className="py-2 text-xs text-muted">
            {APP_NAME} · {t('settings.contentVersion')} {manifest?.contentVersion} · {manifest?.generatedAt?.slice(0, 10)}
          </p>
        </Group>
      </div>
    </div>
  );
}
