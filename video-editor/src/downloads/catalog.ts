// Paketkatalog des Download-Centers. Mengen ergeben zusammen gut 100 GB.
import type { AssetCategory } from '../types';
import type { Kind, SourceId } from './sources';

export interface PackageDef {
  id: string;
  group: 'Videos' | 'Musik' | 'Sounds' | 'Bilder';
  label: string;
  icon: string;
  category: AssetCategory;
  sub: string;
  kind: Kind;
  target: number;
  /** Durchschnittliche Dateigröße in MB (für die Schätzung) */
  avgMB: number;
  sources: SourceId[];
  queries: string[];
  minDuration?: number;
  maxDuration?: number;
}

const V = (sub: string, label: string, icon: string, target: number, queries: string[]): PackageDef =>
  ({ id: `video-${sub}`, group: 'Videos', label, icon, category: 'video', sub, kind: 'video', target, avgMB: 24, sources: ['pixabay'], queries });
const M = (sub: string, label: string, icon: string, queries: string[]): PackageDef =>
  ({ id: `music-${sub}`, group: 'Musik', label, icon, category: 'music', sub, kind: 'music', target: 250, avgMB: 4.5, sources: ['freesound', 'openverse'], queries, minDuration: 30, maxDuration: 420 });
const S = (sub: string, label: string, icon: string, target: number, queries: string[]): PackageDef =>
  ({ id: `sfx-${sub}`, group: 'Sounds', label, icon, category: 'sfx', sub, kind: 'sfx', target, avgMB: 0.25, sources: ['freesound', 'openverse'], queries, maxDuration: 30 });
const I = (sub: string, label: string, icon: string, target: number, queries: string[], extra: Partial<PackageDef> = {}): PackageDef =>
  ({ id: `image-${sub}`, group: 'Bilder', label, icon, category: 'image', sub, kind: 'image', target, avgMB: 0.45, sources: ['pixabay', 'openverse'], queries, ...extra });

export const CATALOG: PackageDef[] = [
  V('natur', 'Natur', '🌲', 600, ['forest', 'waterfall', 'mountains', 'flowers', 'clouds timelapse', 'sunset', 'river', 'rain', 'snow', 'autumn leaves', 'desert', 'aerial landscape']),
  V('meer', 'Meer & Schiff', '🌊', 600, ['ocean waves', 'sea', 'beach', 'underwater', 'ship', 'cruise', 'harbor', 'surf', 'island', 'coral reef', 'storm sea', 'lighthouse']),
  V('stadt', 'Stadt', '🏙️', 550, ['city night', 'traffic', 'skyline', 'street', 'neon lights', 'subway', 'people walking', 'timelapse city', 'rooftop', 'bridge', 'downtown']),
  V('weltraum', 'Weltraum', '🌌', 400, ['space', 'galaxy', 'stars', 'planet', 'nebula', 'earth from space', 'moon', 'milky way', 'astronaut', 'universe']),
  V('horror', 'Horror-Atmosphäre', '👻', 450, ['dark forest', 'fog', 'abandoned', 'creepy', 'haunted house', 'candle dark', 'storm night', 'cemetery', 'smoke dark', 'old corridor']),
  V('hintergrund', 'Hintergründe & Loops', '🎨', 600, ['abstract background', 'particles', 'bokeh', 'loop background', 'gradient', 'light rays', 'smoke', 'ink', 'geometric', 'liquid', 'glitter', 'light leak']),
  V('greenscreen', 'Green Screen', '🟩', 400, ['green screen', 'greenscreen', 'chroma key', 'green background', 'green screen effect', 'green screen animation']),

  M('spannend', 'Spannend', '😬', ['suspense', 'tension', 'thriller', 'mystery', 'dramatic', 'investigation']),
  M('traurig', 'Traurig', '😢', ['sad piano', 'melancholic', 'emotional', 'sad strings', 'nostalgic', 'heartbreak']),
  M('episch', 'Episch', '⚔️', ['epic orchestral', 'cinematic', 'trailer', 'heroic', 'epic drums', 'battle']),
  M('chill', 'Chill / Lo-Fi', '☕', ['lofi', 'chill', 'ambient music', 'relaxing', 'chillhop', 'jazz loop']),
  M('horror', 'Horror', '🩸', ['horror music', 'creepy music', 'dark ambient', 'scary', 'drone dark', 'halloween']),
  M('lustig', 'Lustig', '🤪', ['funny music', 'comedy', 'ukulele', 'quirky', 'cartoon', 'happy']),

  S('whoosh', 'Whoosh', '💨', 1200, ['whoosh', 'swoosh', 'swish', 'transition', 'air pass', 'fast by']),
  S('hit', 'Hit', '👊', 1100, ['hit', 'punch', 'slam', 'knock', 'thud', 'smack']),
  S('impact', 'Impact', '💥', 1000, ['impact', 'cinematic boom', 'explosion', 'trailer hit', 'bass drop', 'braam']),
  S('riser', 'Riser', '📈', 800, ['riser', 'uplifter', 'build up', 'tension rise', 'reverse cymbal', 'sweep']),
  S('ambience', 'Ambience', '🌫️', 1500, ['ambience', 'ocean waves', 'ship engine', 'rain', 'wind', 'crowd', 'city ambience', 'forest ambience', 'night', 'room tone']),
  S('horror', 'Horror', '😱', 1200, ['scream', 'creepy', 'ghost', 'horror', 'heartbeat', 'door creak', 'whisper', 'monster']),
  S('comedy', 'Comedy', '🤡', 1000, ['cartoon', 'boing', 'funny', 'fail', 'laugh', 'squeak', 'slide whistle', 'pop']),
  S('ui', 'UI & Klicks', '🔘', 1100, ['click', 'notification', 'pop', 'button', 'ding', 'typing', 'beep', 'swipe']),
  S('natur', 'Natur', '🐦', 1100, ['birds', 'water stream', 'thunder', 'fire crackling', 'insects', 'waves', 'leaves', 'rain drops']),

  I('hintergrund', 'Hintergründe', '🖼️', 7000, ['background', 'wallpaper', 'sky', 'sunset', 'night sky', 'ocean', 'city night', 'fog', 'mountains', 'space', 'abstract', 'gradient', 'beach', 'forest', 'storm', 'desert', 'texture paper', 'dark background']),
  I('natur', 'Natur & Reise', '🏝️', 5000, ['nature', 'travel', 'cruise ship', 'island', 'harbor', 'lighthouse', 'waterfall', 'animals', 'flowers', 'landscape', 'tropical', 'snow']),
  I('textur', 'Texturen', '🧱', 3000, ['texture', 'grunge', 'paper', 'wood', 'concrete', 'metal', 'fabric', 'marble', 'rust']),
  I('sticker', 'Sticker (transparent)', '⭐', 3000, ['emoji', 'arrow', 'icon', 'star', 'heart', 'speech bubble', 'badge', 'frame', 'sticker', 'cartoon'], { kind: 'sticker', sources: ['pixabay'], avgMB: 0.25 }),
  I('overlay', 'Overlays', '✨', 2000, ['light leak', 'bokeh', 'lens flare', 'film grain', 'dust', 'smoke overlay', 'sparkle', 'rain overlay', 'snow overlay'], { category: 'overlay', avgMB: 0.5 }),
];

export const estimateBytes = (p: PackageDef) => p.target * p.avgMB * 1024 * 1024;
export const GROUPS = ['Videos', 'Musik', 'Sounds', 'Bilder'] as const;
