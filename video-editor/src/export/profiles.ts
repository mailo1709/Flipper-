// Fertige Export-Einstellungen („Profile“) – ein Tippen statt vieler Einstellungen
export interface ExportProfile {
  id: string; label: string; hint: string;
  /** erwartetes Format (null = egal) */
  aspect: '9:16' | '16:9' | '1:1' | '4:5' | null;
  short: number; fps: number; q: 'std' | 'high' | 'max'; codec: 'h264' | 'hevc';
  /** Lautstärke vorher auf diesen Wert angleichen (LUFS) */
  lufs?: number;
  custom?: boolean;
}

export const PROFILES: ExportProfile[] = [
  { id: 'tiktok', label: 'TikTok', hint: '9:16 · 1080p · 30 fps', aspect: '9:16', short: 1080, fps: 30, q: 'high', codec: 'h264', lufs: -14 },
  { id: 'reels', label: 'Instagram Reels', hint: '9:16 · 1080p · 30 fps', aspect: '9:16', short: 1080, fps: 30, q: 'high', codec: 'h264', lufs: -14 },
  { id: 'shorts', label: 'YouTube Shorts', hint: '9:16 · 1080p · 60 fps', aspect: '9:16', short: 1080, fps: 60, q: 'high', codec: 'h264', lufs: -14 },
  { id: 'youtube', label: 'YouTube', hint: '16:9 · 1080p · 30 fps', aspect: '16:9', short: 1080, fps: 30, q: 'high', codec: 'h264', lufs: -14 },
  { id: 'story', label: 'Story', hint: '9:16 · 1080p · kleiner', aspect: '9:16', short: 1080, fps: 30, q: 'std', codec: 'h264' },
  { id: 'chat', label: 'WhatsApp & Co.', hint: '720p · klein zum Verschicken', aspect: null, short: 720, fps: 30, q: 'std', codec: 'h264' },
  { id: 'best', label: 'Beste Qualität', hint: '4K · zum Aufheben', aspect: null, short: 2160, fps: 30, q: 'max', codec: 'h264' },
];

/** Passt das Profil zum Projektformat? Liefert das gewünschte Seitenverhältnis, falls nicht */
export function aspectMismatch(p: ExportProfile, w: number, h: number): string | null {
  if (!p.aspect) return null;
  const [a, b] = p.aspect.split(':').map(Number);
  return Math.abs(w / h - a / b) > 0.02 ? p.aspect : null;
}

// Eigene Profile (pro Gerät)
const KEY = 'seacut.exportProfiles';
export function customProfiles(): ExportProfile[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveCustomProfile(p: Omit<ExportProfile, 'id' | 'custom'>) {
  const list = [...customProfiles(), { ...p, id: 'my-' + Date.now().toString(36), custom: true }];
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* privat */ }
  return list;
}
export function deleteCustomProfile(id: string) {
  const list = customProfiles().filter((p) => p.id !== id);
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* privat */ }
  return list;
}
const LAST = 'seacut.lastExportProfile';
export const lastProfile = () => { try { return localStorage.getItem(LAST); } catch { return null; } };
export const rememberProfile = (id: string) => { try { localStorage.setItem(LAST, id); } catch { /* privat */ } };
