import { useState } from 'react';

const STORAGE_KEY = 'barberia-appearance';
const themes = [
  { id: 'light', label: 'Claro', description: 'Fondos claros y acentos índigo.' },
  { id: 'dark', label: 'Oscuro', description: 'Carbón y dorado, el estilo original.' },
  { id: 'colorful', label: 'Colorido', description: 'Índigo, turquesa y fucsia sobre un fondo luminoso.' },
];

export function readTheme() {
  try {
    const value = localStorage.getItem(STORAGE_KEY);
    if (themes.some(({ id }) => id === value)) return value;
  } catch {
    // The theme can still be changed for the current session.
  }
  return 'dark';
}

export function applyTheme(value) {
  document.documentElement.dataset.theme = value;
  document.documentElement.classList.toggle('dark', value === 'dark');
  const browserColors = { light: '#f6f7ff', dark: '#171513', colorful: '#f8fafc' };
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', browserColors[value]);
}

export default function Appearance() {
  const [theme, setTheme] = useState(() => document.documentElement.dataset.theme || readTheme());

  function choose(value) {
    setTheme(value);
    applyTheme(value);
    try {
      localStorage.setItem(STORAGE_KEY, value);
    } catch {
      // Keep the theme active until the page reloads.
    }
  }

  return (
    <section>
      <h1 className="font-headline-lg text-headline-lg-mobile lg:text-headline-lg">Apariencia</h1>
      <p className="mt-1 text-on-surface-variant">Elegí cómo querés ver el CRM en este dispositivo.</p>
      <fieldset className="mt-space-lg">
        <legend className="text-title-md">Tema del CRM</legend>
        <div className="mt-3 grid gap-3 md:grid-cols-3">
          {themes.map(({ id, label, description }) => (
            <label key={id} className="theme-option card block cursor-pointer">
              <span className="flex items-center gap-3">
                <input type="radio" name="appearance" value={id} checked={theme === id} onChange={() => choose(id)} />
                <span className="font-semibold">{label}</span>
              </span>
              <span className="mt-2 block text-body-sm text-on-surface-variant">{description}</span>
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
