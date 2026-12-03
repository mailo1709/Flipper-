// Lädt die KI-Modelle für easyCut und packt sie als ZIP für den Offline-Import (Download-Center → „Aus ZIP“)
//   npm run model                → Untertitel (Whisper tiny, ~45 MB)
//   npm run model -- stimme      → Vorlesestimme Thorsten (~63 MB); weitere: kerstin, ramona, eva
//   npm run model -- bildki      → Bild-KI CLIP (~152 MB)
//   npm run model -- alle        → alles
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fetchRetry } from './util.mjs';
import { ZipWriter } from './zip.mjs';

const HF = () => process.env.HF_BASE || 'https://huggingface.co';
const PIPER = 'rhasspy/piper-voices/resolve/v1.0.0';
const VOICES = {
  thorsten: 'de/de_DE/thorsten/medium/de_DE-thorsten-medium.onnx',
  kerstin: 'de/de_DE/kerstin/low/de_DE-kerstin-low.onnx',
  ramona: 'de/de_DE/ramona/low/de_DE-ramona-low.onnx',
  eva: 'de/de_DE/eva_k/x_low/de_DE-eva_k-x_low.onnx',
};
const SETS = {
  whisper: { zip: 'seacut-untertitel-modell.zip', where: 'Untertitel-Modell', files: ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'].map((f) => [`Xenova/whisper-tiny/${f}`, `Xenova/whisper-tiny/resolve/main/${f}`]) },
  bildki: { zip: 'easycut-bild-ki.zip', where: 'Bild-KI', files: ['config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'special_tokens_map.json', 'onnx/model_quantized.onnx'].map((f) => [`Xenova/clip-vit-base-patch32/${f}`, `Xenova/clip-vit-base-patch32/resolve/main/${f}`]) },
};
for (const [k, p] of Object.entries(VOICES)) SETS[k] = { zip: `easycut-stimme-${k}.zip`, where: 'Vorlesestimmen', files: [[p.split('/').pop(), `${PIPER}/${p}`], [p.split('/').pop() + '.json', `${PIPER}/${p}.json`]] };

async function one(name, packDir) {
  const set = SETS[name];
  if (!set) throw new Error(`Unbekannt: ${name}. Möglich: ${Object.keys(SETS).join(', ')}, stimme, alle`);
  const path = join(packDir, set.zip);
  const zip = new ZipWriter(path);
  for (const [inZip, rel] of set.files) {
    process.stdout.write(`⬇️  ${inZip} … `);
    const res = await fetchRetry(`${HF()}/${rel}`, {}, { label: 'Modell' });
    if (!res.ok) throw new Error(`${inZip}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await zip.addBuffer(inZip, buf);
    console.log(`${(buf.length / 1e6).toFixed(1)} MB`);
  }
  await zip.close();
  console.log(`✓ ${path}\n  In easyCut: Download-Center → ${set.where} → „Aus ZIP“.\n`);
}

export async function runModel(outDir, which = 'whisper') {
  const packDir = join(outDir, 'packs');
  mkdirSync(packDir, { recursive: true });
  const names = which === 'alle' ? ['whisper', 'thorsten', 'bildki'] : which === 'stimme' ? ['thorsten'] : [which];
  for (const n of names) await one(n, packDir);
}
