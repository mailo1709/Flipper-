// Lädt das Spracherkennungs-Modell (Whisper tiny, ~45 MB) und packt es als ZIP für den Offline-Import in easyCut
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { fetchRetry } from './util.mjs';
import { ZipWriter } from './zip.mjs';

const MODEL = 'Xenova/whisper-tiny';
const FILES = ['config.json', 'generation_config.json', 'preprocessor_config.json', 'tokenizer.json', 'tokenizer_config.json', 'onnx/encoder_model_quantized.onnx', 'onnx/decoder_model_merged_quantized.onnx'];

export async function runModel(outDir) {
  const base = process.env.HF_BASE || 'https://huggingface.co';
  const packDir = join(outDir, 'packs');
  mkdirSync(packDir, { recursive: true });
  const path = join(packDir, 'seacut-untertitel-modell.zip');
  const zip = new ZipWriter(path);
  for (const f of FILES) {
    const url = `${base}/${MODEL}/resolve/main/${f}`;
    process.stdout.write(`⬇️  ${f} … `);
    const res = await fetchRetry(url, {}, { label: 'Modell' });
    if (!res.ok) throw new Error(`${f}: HTTP ${res.status}`);
    const buf = Buffer.from(await res.arrayBuffer());
    await zip.addBuffer(`${MODEL}/${f}`, buf);
    console.log(`${(buf.length / 1e6).toFixed(1)} MB`);
  }
  await zip.close();
  console.log(`\n✓ ${path}\n  In easyCut: Download-Center → Untertitel-Modell → „Aus ZIP“.`);
}
