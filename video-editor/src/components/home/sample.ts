// Prozedural erzeugte Beispielbilder für Galerie-Vorschauen (keine Dateien nötig)
let a: HTMLCanvasElement | null = null, b: HTMLCanvasElement | null = null;
function make(top: string, bottom: string, sun: string, seed: number) {
  const c = document.createElement('canvas');
  c.width = 270; c.height = 480;
  const g = c.getContext('2d')!;
  const gr = g.createLinearGradient(0, 0, 0, 480);
  gr.addColorStop(0, top); gr.addColorStop(0.62, bottom); gr.addColorStop(0.63, '#0e7490'); gr.addColorStop(1, '#082f49');
  g.fillStyle = gr; g.fillRect(0, 0, 270, 480);
  g.fillStyle = sun; g.beginPath(); g.arc(135 + seed * 30, 290, 60, Math.PI, 0); g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)'; g.font = 'bold 34px Anton, sans-serif'; g.textAlign = 'center';
  g.fillText(seed ? 'B' : 'A', 135, 110);
  return c;
}
export function sampleA() { return (a ??= make('#1e1b4b', '#f43f5e', '#fde68a', 0)); }
export function sampleB() { return (b ??= make('#022c22', '#22d3ee', '#f0abfc', 1)); }
