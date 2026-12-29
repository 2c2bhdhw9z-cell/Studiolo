// Theme from settings: <html data-theme data-accent>, text scale and reduced motion.
const ACCENTS = ['lapis', 'vermilion', 'verdigris', 'ochre', 'malachite', 'murex'];

export function resolveTheme(theme, now = new Date()) {
  if (theme === 'day' || theme === 'lamplight') return theme;
  const h = now.getHours();
  return h >= 7 && h < 19 ? 'day' : 'lamplight'; // auto: day from 07:00 to 19:00 local time
}

export function applyTheme(s = {}) {
  const root = document.documentElement;
  root.dataset.theme = resolveTheme(s.theme);
  root.dataset.themeSetting = s.theme || 'auto';
  root.dataset.accent = ACCENTS.includes(s.accent) ? s.accent : 'lapis';
  const scale = typeof s.textScale === 'number' && s.textScale >= 0.8 && s.textScale <= 1.5 ? s.textScale : 1;
  root.style.setProperty('--st-text-scale', String(scale));
  root.dataset.reduceMotion = s.reduceMotion ? 'true' : 'false';
}
