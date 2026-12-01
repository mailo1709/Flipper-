// Profi-Modus: Einstellungen des Desktop-Layouts (pro Gerät gespeichert)
import { create } from 'zustand';
import type { PanelId } from '../store/uiStore';

export type Workspace = 'schnitt' | 'audio' | 'effekte' | 'text';
interface ProState {
  pro: boolean;
  workspace: Workspace;
  leftTab: PanelId;
  /** Breite links/rechts und Höhe der Timeline in Pixeln */
  left: number; right: number; timeline: number;
  setPro(v: boolean): void;
  setLeftTab(t: PanelId): void;
  setSize(k: 'left' | 'right' | 'timeline', v: number): void;
  setWorkspace(w: Workspace): void;
  resetSizes(): void;
}
const KEY = 'seacut.pro';
const DEF = { pro: false, workspace: 'schnitt' as Workspace, leftTab: 'library' as PanelId, left: 340, right: 340, timeline: 300 };
const load = () => { try { return { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return DEF; } };

/** Arbeitsbereiche: welche Medien links liegen und wie groß die Bereiche sind */
export const WORKSPACES: { id: Workspace; label: string; leftTab: PanelId; sizes: { left: number; right: number; timeline: number } }[] = [
  { id: 'schnitt', label: 'Schnitt', leftTab: 'library', sizes: { left: 340, right: 340, timeline: 300 } },
  { id: 'audio', label: 'Audio', leftTab: 'audio', sizes: { left: 360, right: 380, timeline: 380 } },
  { id: 'effekte', label: 'Effekte', leftTab: 'effects', sizes: { left: 320, right: 400, timeline: 260 } },
  { id: 'text', label: 'Text', leftTab: 'text', sizes: { left: 360, right: 380, timeline: 280 } },
];

export const usePro = create<ProState>((set, get) => {
  const save = () => { const { pro, workspace, leftTab, left, right, timeline } = get(); try { localStorage.setItem(KEY, JSON.stringify({ pro, workspace, leftTab, left, right, timeline })); } catch { /* privat */ } };
  return {
    ...load(),
    setPro: (pro) => { set({ pro }); save(); },
    setLeftTab: (leftTab) => { set({ leftTab }); save(); },
    setSize: (k, v) => { set({ [k]: Math.round(v) } as Partial<ProState>); save(); },
    setWorkspace: (w) => { const ws = WORKSPACES.find((x) => x.id === w)!; set({ workspace: w, leftTab: ws.leftTab, ...ws.sizes }); save(); },
    resetSizes: () => { const ws = WORKSPACES.find((x) => x.id === get().workspace)!; set({ ...ws.sizes }); save(); },
  };
});
