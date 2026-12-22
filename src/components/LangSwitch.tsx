import type { Lang } from '../schema/content';
import { useApp } from '../state/app';

const OPTIONS: { v: Lang; label: string }[] = [
  { v: 'ko', label: '한국어' },
  { v: 'en', label: 'English' },
];

/** The one language control: interface, commentary and Bible text all follow it. */
export function LangSwitch() {
  const { lang, updateSettings, t } = useApp();
  return (
    <div className="inline-flex shrink-0 rounded-full bg-paper-2 p-0.5" role="group" aria-label={t('settings.language')}>
      {OPTIONS.map((o) => (
        <button key={o.v} type="button" lang={o.v} aria-pressed={lang === o.v} onClick={() => updateSettings({ lang: o.v })} className={`rounded-full px-3 py-1.5 text-sm ${lang === o.v ? 'bg-paper text-ink shadow-sm' : 'text-muted'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
