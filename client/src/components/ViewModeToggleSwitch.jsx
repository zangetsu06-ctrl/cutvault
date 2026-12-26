import { useTheme } from './ThemeContext';

export default function ViewModeToggleSwitch({ viewMode, onChange }) {
  const { isDark } = useTheme();
  const isGrid = viewMode === 'grid';

  return (
    <div
      className={`relative inline-flex items-center p-1 rounded-xl border transition-colors duration-300 shadow-2xs ${
        isDark ? 'bg-zinc-900 border-zinc-800' : 'bg-slate-100/90 border-slate-200'
      }`}
    >
      {/* Animated Sliding Background Indicator */}
      <span
        className={`absolute top-1 bottom-1 w-8 rounded-lg shadow-xs transition-transform duration-350 ease-[cubic-bezier(0.34,1.56,0.64,1)] ${
          isDark 
            ? 'bg-zinc-800 border border-zinc-700/80' 
            : 'bg-white border border-slate-200'
        } ${isGrid ? 'translate-x-0' : 'translate-x-8'}`}
      />

      {/* Grid View Button */}
      <button
        type="button"
        onClick={() => onChange('grid')}
        aria-label="Grid View"
        title="Grid View"
        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-200 cursor-pointer active:scale-95 ${
          isGrid
            ? (isDark ? 'text-white' : 'text-slate-900')
            : (isDark ? 'text-zinc-500 hover:text-zinc-300' : 'text-slate-400 hover:text-slate-700')
        }`}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z" />
        </svg>
      </button>

      {/* List View Button */}
      <button
        type="button"
        onClick={() => onChange('list')}
        aria-label="List View"
        title="List View"
        className={`relative z-10 flex h-8 w-8 items-center justify-center rounded-lg transition-colors duration-200 cursor-pointer active:scale-95 ${
          !isGrid
            ? (isDark ? 'text-white' : 'text-slate-900')
            : (isDark ? 'text-zinc-500 hover:text-zinc-300' : 'text-slate-400 hover:text-slate-700')
        }`}
      >
        <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 10h16M4 14h16M4 18h16" />
        </svg>
      </button>
    </div>
  );
}
