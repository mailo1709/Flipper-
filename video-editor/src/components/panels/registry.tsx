// Erweiterungspunkt für weitere Werkzeug-Panels (Effekte, Keyframes, Chroma, Audio …)
import type { ReactNode } from 'react';
import type { Clip } from '../../types';
import type { PanelId } from '../../store/uiStore';

type Renderer = (c: Clip) => ReactNode;
const panels = new Map<PanelId, { title: string; render: Renderer }>();
export function registerPanel(id: PanelId, title: string, render: Renderer) { panels.set(id, { title, render }); }
export const extraPanel = (id: PanelId, c: Clip) => panels.get(id)?.render(c) ?? null;
export const extraPanelTitle = (id: PanelId) => panels.get(id)?.title;
