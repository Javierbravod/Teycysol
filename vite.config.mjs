import { defineConfig } from 'vite';
import { readFile, writeFile } from 'node:fs/promises';
import { brotliCompress, brotliDecompress, constants } from 'node:zlib';
import { promisify } from 'node:util';
import { resolve } from 'node:path';

const compress = promisify(brotliCompress);
const decompress = promisify(brotliDecompress);

export default defineConfig({
  plugins: [{
    name: 'tl250-brotli',
    apply: 'build',
    async writeBundle(options) {
      const model = resolve(options.dir ?? 'dist', 'assets/TL250.glb');
      const raw = await readFile(model);
      const packed = await compress(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9 } });
      if (!raw.equals(await decompress(packed))) throw new Error('TL250 Brotli no conserva el modelo');
      await writeFile(model + '.br', packed);
    }
  }]
});
