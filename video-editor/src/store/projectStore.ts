import { create } from 'zustand';
import { db } from '../db/db';
import type { Clip, Project, ProjectData, TrackKind } from '../types';
import { uid, emptyProjectData, ASPECTS } from '../types';
import { ensureLanes, settleLanes } from '../timeline/tracks';

const MAX_HISTORY = 100;

interface State {
  project: Project | null;
  past: ProjectData[];
  future: ProjectData[];
  selectedId: string | null;
  /** Mehrfachauswahl (enthält selectedId) */
  selectedIds: string[];
  time: number;
  playing: boolean;
  zoom: number; // Pixel pro Sekunde
  dirty: boolean;
  open(p: Project): void;
  close(): void;
  /** Änderung mit Undo-Eintrag */
  commit(fn: (d: ProjectData) => void): void;
  /** Änderung ohne Undo-Eintrag (z. B. während eines Drags); vorher beginGesture() */
  live(fn: (d: ProjectData) => void): void;
  beginGesture(): void;
  /** Letzten Undo-Schnappschuss verwerfen (Geste ohne Änderung) */
  undoIfUnchanged(): void;
  undo(): void;
  redo(): void;
  select(id: string | null): void;
  /** Clip zur Auswahl hinzufügen/entfernen (⇧/⌘-Klick, Mehrfachauswahl-Modus) */
  toggleSelect(id: string): void;
  selectMany(ids: string[]): void;
  setTime(t: number): void;
  setPlaying(p: boolean): void;
  setZoom(z: number): void;
  rename(name: string): void;
}

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));

export const useProject = create<State>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selectedId: null,
  selectedIds: [],
  time: 0,
  playing: false,
  zoom: 60,
  dirty: false,
  open: (p) => { const data = { ...emptyProjectData(), ...p.data }; ensureLanes(data); set({ project: { ...p, data }, past: [], future: [], selectedId: null, selectedIds: [], time: 0, playing: false, dirty: false }); },
  close: () => set({ project: null, past: [], future: [], selectedId: null, selectedIds: [], playing: false }),
  commit: (fn) => {
    const { project, past } = get();
    if (!project) return;
    const before = clone(project.data);
    const data = clone(project.data);
    fn(data);
    normalize(data, true, get().selectedId ?? undefined);
    set({ project: { ...project, data }, past: [...past.slice(-MAX_HISTORY + 1), before], future: [], dirty: true });
  },
  beginGesture: () => {
    const { project, past } = get();
    if (!project) return;
    set({ past: [...past.slice(-MAX_HISTORY + 1), clone(project.data)], future: [] });
  },
  undoIfUnchanged: () => {
    const { project, past } = get();
    if (!project || !past.length) return;
    if (JSON.stringify(past[past.length - 1]) === JSON.stringify(project.data)) set({ past: past.slice(0, -1) });
  },
  live: (fn) => {
    const { project } = get();
    if (!project) return;
    const data = clone(project.data);
    fn(data);
    normalize(data);
    set({ project: { ...project, data }, dirty: true });
  },
  undo: () => {
    const { project, past, future } = get();
    if (!project || !past.length) return;
    const prev = past[past.length - 1];
    set({ project: { ...project, data: prev }, past: past.slice(0, -1), future: [clone(project.data), ...future], dirty: true });
  },
  redo: () => {
    const { project, past, future } = get();
    if (!project || !future.length) return;
    const next = future[0];
    set({ project: { ...project, data: next }, past: [...past, clone(project.data)], future: future.slice(1), dirty: true });
  },
  select: (id) => set({ selectedId: id, selectedIds: id ? [id] : [] }),
  toggleSelect: (id) => {
    const { selectedIds } = get();
    const has = selectedIds.includes(id);
    const next = has ? selectedIds.filter((x) => x !== id) : [...selectedIds, id];
    set({ selectedIds: next, selectedId: has ? next.at(-1) ?? null : id });
  },
  selectMany: (ids) => set({ selectedIds: ids, selectedId: ids.at(-1) ?? null }),
  setTime: (t) => set({ time: Math.max(0, t) }),
  setPlaying: (p) => set({ playing: p }),
  setZoom: (z) => set({ zoom: Math.max(8, Math.min(400, z)) }),
  rename: (name) => {
    const { project } = get();
    if (project) set({ project: { ...project, name }, dirty: true });
  },
}));

function normalize(d: ProjectData, settle = false, prefer?: string) {
  ensureLanes(d);
  if (settle) settleLanes(d, prefer);
  for (const c of d.clips) {
    c.start = Math.max(0, round(c.start));
    c.duration = Math.max(0.1, round(c.duration));
    c.inPoint = Math.max(0, round(c.inPoint));
  }
  d.clips.sort((a, b) => a.start - b.start);
}
const round = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Projektlänge = Ende des letzten Bild-, Text- oder Voiceover-Clips.
 * Musik und Sounds verlängern das Video nicht (wie bei CapCut) – außer es gibt nur Audio.
 */
export function projectDuration(d: ProjectData) {
  let e = 0, audio = 0;
  for (const c of d.clips) {
    const end = c.start + c.duration;
    if (c.track === 'music' || c.track === 'sfx') audio = Math.max(audio, end);
    else e = Math.max(e, end);
  }
  return e > 0 ? e : audio;
}

export function clipsOn(d: ProjectData, track: TrackKind) {
  return d.clips.filter((c) => c.track === track);
}

export function selectedClip(): Clip | undefined {
  const { project, selectedId } = useProject.getState();
  return project?.data.clips.find((c) => c.id === selectedId);
}

// ─── Persistenz ───
export async function createProject(name: string, aspect = '9:16'): Promise<Project> {
  const a = ASPECTS.find((x) => x.id === aspect) ?? ASPECTS[0];
  const p: Project = { id: uid(), name, createdAt: Date.now(), updatedAt: Date.now(), data: { ...emptyProjectData(), width: a.w, height: a.h } };
  await db.projects.put(p);
  return p;
}

export async function duplicateProject(id: string): Promise<Project | undefined> {
  const p = await db.projects.get(id);
  if (!p) return;
  const copy: Project = { ...clone(p), id: uid(), name: p.name + ' (Kopie)', createdAt: Date.now(), updatedAt: Date.now(), archived: false };
  await db.projects.put(copy);
  return copy;
}

export async function deleteProject(id: string) {
  await db.transaction('rw', db.projects, db.versions, async () => {
    await db.projects.delete(id);
    await db.versions.where('projectId').equals(id).delete();
  });
}

export async function saveNow() {
  const { project } = useProject.getState();
  if (!project) return;
  // Status/Archiv werden auf der Startseite bzw. im Planer geändert → nicht mit altem Stand überschreiben
  const cur = await db.projects.get(project.id);
  const p = { ...project, updatedAt: Date.now(), status: cur ? cur.status : project.status, archived: cur ? cur.archived : project.archived };
  await db.projects.put(p);
  useProject.setState({ dirty: false });
  // Creator Memory (nur wenn eingeschaltet, läuft nebenbei)
  import('./memoryActions').then((m) => m.rememberProject(p)).catch(() => {});
}

// ─── Sicherungsstände (Wiederherstellung) ───
const MAX_VERSIONS = 20;
let lastVersionAt = 0;
let lastVersionJson = '';
export async function snapshotVersion(force = false) {
  const { project } = useProject.getState();
  if (!project) return;
  const json = JSON.stringify(project.data);
  if (!force && (json === lastVersionJson || Date.now() - lastVersionAt < 3 * 60 * 1000)) return;
  lastVersionAt = Date.now();
  lastVersionJson = json;
  await db.versions.add({ projectId: project.id, at: Date.now(), name: project.name, data: JSON.parse(json) });
  const keys = await db.versions.where('[projectId+at]').between([project.id, 0], [project.id, Infinity]).primaryKeys();
  if (keys.length > MAX_VERSIONS) await db.versions.bulkDelete(keys.slice(0, keys.length - MAX_VERSIONS) as number[]);
}

export async function restoreVersion(versionId: number) {
  const v = await db.versions.get(versionId);
  const st = useProject.getState();
  if (!v || !st.project || st.project.id !== v.projectId) return;
  await snapshotVersion(true); // aktuellen Stand vorher sichern
  st.commit((d) => { Object.assign(d, clone(v.data)); });
}

// ─── Absturz-Erkennung: welches Projekt war zuletzt offen? ───
const SESSION_KEY = 'seacut.openProject';
export function markOpen(id: string | null) {
  try { id ? localStorage.setItem(SESSION_KEY, id) : localStorage.removeItem(SESSION_KEY); } catch { /* privater Modus */ }
}
export function lastOpenProject(): string | null {
  try { return localStorage.getItem(SESSION_KEY); } catch { return null; }
}

let saveTimer: any = null;
/** Während eine KI-Vorschau läuft, nicht automatisch speichern (sonst landet ein unbestätigter Stand in der Datenbank) */
let saveHold = false;
export function holdSave(on: boolean) { saveHold = on; if (on) clearTimeout(saveTimer); }
/** Autosave: 800 ms nach der letzten Änderung speichern; alle paar Minuten ein Sicherungsstand */
useProject.subscribe((s, prev) => {
  if (s.project?.id !== prev.project?.id) {
    markOpen(s.project?.id ?? null);
    if (s.project) { lastVersionJson = ''; lastVersionAt = 0; snapshotVersion(true).catch(console.error); }
  }
  if (s.project && s.dirty && !saveHold && (s.project !== prev.project)) {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => { saveNow().catch(console.error); snapshotVersion().catch(console.error); }, 800);
  }
});
window.addEventListener('pagehide', () => { if (!saveHold && useProject.getState().dirty) saveNow(); });
document.addEventListener('visibilitychange', () => { if (!saveHold && document.hidden && useProject.getState().dirty) saveNow(); });
