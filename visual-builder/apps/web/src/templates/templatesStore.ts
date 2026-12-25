import { create } from 'zustand';
import type { PostTemplateCard } from '@vb/schema';
import { api } from '../api.ts';
import { NO_FILTER, type Filter } from './gallery.ts';

type State = {
  /** The panel beside the icon strip. */
  open: boolean;
  list: PostTemplateCard[] | null;
  failed: boolean;
  by: Filter;
  query: string;
  /** The answer to the last search, best first; null while nothing is searched. */
  found: { text: string; ranked: boolean; slugs: string[] } | null;
  searching: boolean;
  searchFailed: boolean;
};
type Actions = {
  setOpen(open: boolean): void;
  load(): Promise<void>;
  setFilter(by: Partial<Filter>): void;
  setQuery(query: string): void;
  search(): Promise<void>;
  showAll(): void;
};

export const initialTemplatesState = (): State => ({ open: false, list: null, failed: false, by: NO_FILTER, query: '', found: null, searching: false, searchFailed: false });

let loading = false;
/** The newest search; an answer to an older one, or to a cleared one, is dropped. */
let asked = 0;

export const useTemplates = create<State & Actions>()((set, get) => ({
  ...initialTemplatesState(),
  setOpen: (open) => set({ open }),
  async load() {
    if (loading || get().list) return;
    loading = true;
    set({ failed: false });
    try { set({ list: await api.templates() }); } catch { set({ failed: true }); } finally { loading = false; }
  },
  setFilter: (by) => set({ by: { ...get().by, ...by } }),
  setQuery(query) {
    set({ query });
    if (query.trim()) return;
    asked++;
    set({ found: null, searching: false, searchFailed: false });
  },
  async search() {
    const text = get().query.trim();
    if (text.length < 2 || get().found?.text === text) return;
    const mine = ++asked;
    set({ searching: true, searchFailed: false });
    try {
      const r = await api.searchTemplates(text);
      if (mine === asked) set({ found: { text, ...r }, searching: false });
    } catch { if (mine === asked) set({ found: null, searching: false, searchFailed: true }); }
  },
  showAll() { asked++; set({ by: NO_FILTER, query: '', found: null, searching: false, searchFailed: false }); },
}));
