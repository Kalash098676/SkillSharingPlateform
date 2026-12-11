import { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { Paintbrush, RotateCcw, Save, CheckCircle2, AlertTriangle } from 'lucide-react';
import api, { getErrorMessage } from '../../services/api';
import { useTheme } from '../../context/ThemeContext';
import { DEFAULT_THEME, isHex, themeChecks } from '../../theme/color';
import { cn } from '../../utils/format';

const FIELDS = [
  ['primary', 'Primary', 'Buttons, links, active navigation'],
  ['secondary', 'Secondary', 'Learning chips, info states'],
  ['accent', 'Accent', 'Highlights and gradients'],
  ['background', 'Background (light)', 'Page background'],
  ['card', 'Card (light)', 'Cards, modals, menus'],
  ['darkBackground', 'Background (dark)', 'Page background in dark mode'],
  ['darkCard', 'Card (dark)', 'Cards in dark mode'],
];

/** Global colours for every member. Changes preview live; nothing is saved until "Save theme". */
export default function ThemeEditorCard({ initial }) {
  const { previewGlobalTheme, reloadGlobalTheme } = useTheme();
  const [theme, setTheme] = useState({ ...DEFAULT_THEME, ...(initial || {}) });
  const [busy, setBusy] = useState(false);
  const saved = useRef(false);

  // Live preview while editing; undo the preview if the admin leaves without saving.
  useEffect(() => {
    if (Object.values(theme).every(isHex)) previewGlobalTheme(theme);
  }, [theme, previewGlobalTheme]);
  useEffect(() => () => { if (!saved.current) reloadGlobalTheme(); }, [reloadGlobalTheme]);

  const checks = themeChecks(theme);
  const failing = checks.filter((c) => !c.pass);
  const invalid = Object.values(theme).some((v) => !isHex(v));
  const set = (k, v) => setTheme((t) => ({ ...t, [k]: v.startsWith('#') ? v : `#${v}` }));

  const save = async () => {
    setBusy(true);
    try {
      const { data } = await api.put('/admin/settings', { theme });
      saved.current = true;
      setTheme({ ...DEFAULT_THEME, ...data.settings.theme });
      await reloadGlobalTheme();
      saved.current = false;
      toast.success('Theme saved for everyone');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="card space-y-5 p-6">
      <div>
        <h2 className="section-title flex items-center gap-2"><Paintbrush size={16} /> Platform theme</h2>
        <p className="mt-1 text-sm text-navy-500">Colours used by every member. Members can still choose light or dark mode and their own accent.</p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {FIELDS.map(([k, label, hint]) => (
          <div key={k} className="flex items-center gap-3">
            <label className="relative h-11 w-11 shrink-0 cursor-pointer overflow-hidden rounded-xl ring-1 ring-navy-200" style={{ background: isHex(theme[k]) ? theme[k] : 'transparent' }}>
              <input type="color" className="absolute inset-0 h-full w-full cursor-pointer opacity-0" value={isHex(theme[k]) ? theme[k] : '#000000'} onChange={(e) => set(k, e.target.value.toUpperCase())} aria-label={`${label} colour picker`} />
            </label>
            <div className="min-w-0 flex-1">
              <label htmlFor={`theme-${k}`} className="block text-sm font-medium text-navy-800">{label}</label>
              <input
                id={`theme-${k}`}
                className={cn('input mt-1 py-1.5 font-mono text-xs uppercase', !isHex(theme[k]) && 'input-error')}
                value={theme[k]}
                maxLength={7}
                onChange={(e) => set(k, e.target.value.toUpperCase())}
                aria-describedby={`theme-${k}-hint`}
              />
              <p id={`theme-${k}-hint`} className="mt-0.5 text-[11px] text-navy-500">{hint}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-navy-100 p-4">
        <p className="mb-2 text-sm font-semibold text-navy-800">Contrast checks (WCAG)</p>
        <ul className="grid gap-1.5 text-sm sm:grid-cols-2">
          {checks.map((c) => (
            <li key={c.label} className={cn('flex items-center gap-2', c.pass ? 'text-navy-600' : 'text-rose-700')}>
              {c.pass ? <CheckCircle2 size={15} className="text-emerald-600" /> : <AlertTriangle size={15} />}
              {c.label}: <b>{c.ratio}:1</b> <span className="text-xs text-navy-400">(min {c.min})</span>
            </li>
          ))}
        </ul>
        {failing.length > 0 && <p className="mt-2 text-xs text-rose-700">Fix the failing checks before saving, so text stays readable for everyone.</p>}
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <button type="button" className="btn-secondary" onClick={() => setTheme(DEFAULT_THEME)}><RotateCcw size={16} /> Reset to defaults</button>
        <button type="button" className="btn-primary" onClick={save} disabled={busy || invalid || failing.length > 0}><Save size={16} /> {busy ? 'Saving…' : 'Save theme'}</button>
      </div>
    </div>
  );
}
