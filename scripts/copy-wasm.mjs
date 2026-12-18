// Copies the sql.js WebAssembly binary to public/assets so jeep-sqlite (web SQLite) can load it.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';

const src = 'node_modules/sql.js/dist/sql-wasm.wasm';
const destDir = 'public/assets';
if (existsSync(src)) {
  mkdirSync(destDir, { recursive: true });
  copyFileSync(src, `${destDir}/sql-wasm.wasm`);
}
