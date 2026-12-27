/** Site-wide search dialog. Opens from the top bar, the chapter list, or with Ctrl/⌘ K. */
import { Suspense, lazy, useEffect } from 'react';
import { useLearn } from './learnStore';

const SearchDialog = lazy(() => import('./SearchDialog'));
export function SearchButton({ wide }: { wide?: boolean }) {
  const set = useLearn((s) => s.setSearch);
  return <button className={`search-btn ${wide ? 'wide' : 'icon'}`} onClick={() => set(true)} aria-label="Search everything" title="Search everything (Ctrl or ⌘ K)"><span aria-hidden>⌕</span> Search{wide && <kbd>⌘K</kbd>}</button>;
}
export function SiteSearch() {
  const open = useLearn((s) => s.searchOpen), set = useLearn((s) => s.setSearch);
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); set(!useLearn.getState().searchOpen); } };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [set]);
  return open ? <Suspense fallback={null}><SearchDialog close={() => set(false)} /></Suspense> : null;
}
