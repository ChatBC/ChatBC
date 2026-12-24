import { Moon, Sun } from 'lucide-react';
import type { TranslationDict } from '../lib/i18n';

interface ThemeToggleProps {
  isDark: boolean;
  onToggle: () => void;
  t: TranslationDict;
  showLabel?: boolean;
}

export function ThemeToggle({ isDark, onToggle, t, showLabel = false }: ThemeToggleProps) {
  const label = isDark ? t.switchToLight : t.switchToDark;
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={label}
      title={isDark ? t.lightMode : t.darkMode}
      className={`min-h-[40px] ${
        showLabel ? 'px-3.5' : 'min-w-[40px] px-2.5'
      } rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0`}
    >
      {isDark ? (
        <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
      ) : (
        <Moon className="w-4 h-4 text-slate-700" aria-hidden="true" />
      )}
      {showLabel && <span>{isDark ? t.lightMode : t.darkMode}</span>}
    </button>
  );
}
