import { useTranslation } from 'react-i18next';
import { setThemePref, THEME_PREFS, useThemePref } from '../../platform/theme';

/** Appearance: follow the system, or always light / dark. */
export function ThemeSection() {
  const { t } = useTranslation();
  const pref = useThemePref();
  return (
    <section className="settings-section">
      <h4 className="settings-section__title">{t('theme.title')}</h4>
      <fieldset className="pill-tabs theme-switch" aria-label={t('theme.title')}>
        {THEME_PREFS.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={pref === option}
            className={`pill-tabs__tab${pref === option ? ' pill-tabs__tab--on' : ''}`}
            onClick={() => setThemePref(option)}
          >
            {t(`theme.${option}`)}
          </button>
        ))}
      </fieldset>
    </section>
  );
}
