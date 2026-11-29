// Aktionen für ein Mediathek-Element (Long-Press/Kontextmenü) – wird in Etappe 5 erweitert
import type { Asset } from '../../types';
type Action = (a: Asset) => void;
let handler: Action | null = null;
export function setAssetActionHandler(h: Action) { handler = h; }
export function assetActions(a: Asset) { handler?.(a); }
