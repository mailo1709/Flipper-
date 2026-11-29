/** Datei über das Teilen-Menü anbieten (iOS: „In Fotos sichern“/„In Dateien sichern“), sonst herunterladen */
export async function shareOrDownload(file: File) {
  const nav = navigator as any;
  if (nav.canShare?.({ files: [file] })) {
    try { await nav.share({ files: [file], title: file.name }); return; } catch (e: any) { if (e?.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a'); a.href = url; a.download = file.name; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
