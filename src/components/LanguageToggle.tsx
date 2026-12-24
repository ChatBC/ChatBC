import { Languages } from 'lucide-react';
import type { Language } from '../types';

interface LanguageToggleProps {
  lang: Language;
  onToggle: () => void;
}

export function LanguageToggle({ lang, onToggle }: LanguageToggleProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-label={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
      title={lang === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}
      className="min-h-[40px] px-3 rounded-xl bg-[#F0F2F5] hover:bg-[#E4E6EB] dark:bg-slate-800 dark:hover:bg-slate-700 text-[#050505] dark:text-slate-100 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap shrink-0"
    >
      <Languages className="w-4 h-4 text-[#1877F2]" aria-hidden="true" />
      <span>{lang === 'bn' ? 'EN' : 'বাংলা'}</span>
    </button>
  );
}
