// Baut ein Test-ZIP im gleichen Format wie der Downloader (STORE + library.json)
import { zipSync } from 'fflate';
import { readFileSync, writeFileSync } from 'node:fs';
const f = (n) => new Uint8Array(readFileSync(new URL('./fixtures/' + n, import.meta.url)));
const lib = {
  format: 'seacut-library', version: 1, name: 'Testpaket',
  items: [
    { id: 'song1', file: 'music/episch/song.mp3', type: 'audio', category: 'music', mood: 'episch', title: 'Epischer Testsong', tags: ['test', 'orchester'], duration: 20, source: 'Test', license: 'CC0' },
    { id: 'wh1', file: 'sfx/whoosh/whoosh.mp3', type: 'audio', category: 'sfx', sub: 'whoosh', title: 'Test Whoosh', tags: ['swoosh'], duration: 1, source: 'Test', license: 'CC0' },
    { id: 'img1', file: 'images/photo.jpg', type: 'image', category: 'image', title: 'Testbild', tags: ['muster'], source: 'Test', license: 'Pixabay Content License' },
  ],
};
const zip = zipSync({
  'library.json': new TextEncoder().encode(JSON.stringify(lib)),
  'music/episch/song.mp3': [f('song.mp3'), { level: 0 }],
  'sfx/whoosh/whoosh.mp3': [f('whoosh.mp3'), { level: 0 }],
  'images/photo.jpg': [f('photo.jpg'), { level: 0 }],
  'images/extra/ohne-eintrag.jpg': [f('photo.jpg'), { level: 0 }],
});
writeFileSync(new URL('./fixtures/testpack.zip', import.meta.url), zip);
console.log('testpack.zip', zip.length);
