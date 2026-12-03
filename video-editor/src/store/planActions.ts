// Gemeinsamer Ablauf für alle KI-Änderungen: erst an einer Vorschau ausprobieren, dann bestätigen.
// Übernehmen = genau EIN Rückgängig-Schritt; „Als neue Version“ = neues Projekt, das aktuelle bleibt unverändert.
import { create } from 'zustand';
import type { Project, ProjectData } from '../types';
import { uid } from '../types';
import { db } from '../db/db';
import { useProject, holdSave, snapshotVersion } from './projectStore';
import { diffProject, mergeScopes, type Change, type Scope } from '../ai/editPlan';

export interface Plan { preferNew?: boolean; scopes?: Scope[]; label: string; before: ProjectData; after: ProjectData; changes: Change[]; showing: 'before' | 'after' }
export const usePlan = create<{ plan: Plan | null }>(() => ({ plan: null }));

const clone = <T,>(x: T): T => JSON.parse(JSON.stringify(x));
let restore: { past: ProjectData[]; future: ProjectData[]; dirty: boolean } | null = null;

function setData(data: ProjectData) {
  const p = useProject.getState().project;
  if (p) useProject.setState({ project: { ...p, data: clone(data) } });
}

/** Aktion ausführen, Ergebnis als Vorschlag merken, Projekt wieder auf „vorher“ setzen. null = keine Änderung. */
export async function stagePlan(label: string, run: () => Promise<unknown>): Promise<Plan | null> {
  const st = useProject.getState();
  if (!st.project) throw new Error('Kein Projekt geöffnet');
  if (usePlan.getState().plan) discardPlan();
  const before = clone(st.project.data);
  restore = { past: st.past, future: st.future, dirty: st.dirty };
  holdSave(true);
  try { await run(); } catch (e) { setData(before); useProject.setState(restore); restore = null; holdSave(false); throw e; }
  const after = clone(useProject.getState().project!.data);
  const changes = diffProject(before, after);
  if (!changes.length) { setData(before); useProject.setState(restore); restore = null; holdSave(false); return null; }
  // Vorschau zeigt sofort den neuen Stand; Rückgängig-Verlauf bleibt wie vorher
  useProject.setState({ past: restore.past, future: restore.future });
  const plan: Plan = { label, before, after, changes, showing: 'after' };
  usePlan.setState({ plan });
  return plan;
}

export function showPlan(which: 'before' | 'after') {
  const plan = usePlan.getState().plan;
  if (!plan) return;
  setData(which === 'before' ? plan.before : plan.after);
  usePlan.setState({ plan: { ...plan, showing: which } });
}

function finish() {
  const plan = usePlan.getState().plan!;
  setData(plan.before);
  if (restore) useProject.setState(restore);
  restore = null;
  holdSave(false);
  usePlan.setState({ plan: null });
  return plan;
}

export function discardPlan() { if (usePlan.getState().plan) finish(); }

/** Gewählte Bereiche als EIN Bearbeitungsschritt übernehmen */
export async function applyPlan(scopes: Set<Scope>) {
  const plan = finish();
  await snapshotVersion(true).catch(() => {});
  const data = mergeScopes(plan.before, plan.after, scopes);
  useProject.getState().commit((d) => {
    for (const k of Object.keys(d)) delete (d as any)[k];
    Object.assign(d, data);
  });
}

/** Ergebnis als neues Projekt speichern – das geöffnete Projekt bleibt unverändert */
export async function planAsNewVersion(scopes: Set<Scope>): Promise<Project> {
  const plan = usePlan.getState().plan!;
  const cur = useProject.getState().project!;
  const data = mergeScopes(plan.before, plan.after, scopes);
  finish();
  const copy: Project = { ...clone(cur), id: uid(), name: `${cur.name} – ${plan.label}`.slice(0, 80), data, createdAt: Date.now(), updatedAt: Date.now(), archived: false, status: cur.status };
  await db.projects.put(copy);
  return copy;
}
