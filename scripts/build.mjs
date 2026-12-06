import { execFileSync } from 'node:child_process';
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

function walkFiles(dir) {
  const results = [];
  if (!existsSync(dir)) {
    return results;
  }
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (entry.isFile()) {
      results.push(fullPath);
    }
  }
  return results;
}

/**
 * Rewrites relative TypeScript module specifiers (.ts) to browser-compatible (.js).
 */
export function rewriteTsImportSpecifiers(jsCode) {
  return jsCode
    .replace(
      /(\b(?:from|import)\s*['"])(\.\.?\/[^'"]+)\.ts(['"])/g,
      '$1$2.js$3',
    )
    .replace(
      /(\bimport\s*\(\s*['"])(\.\.?\/[^'"]+)\.ts(['"]\s*\))/g,
      '$1$2.js$3',
    );
}

export function buildProject({ quiet = false } = {}) {
  const startedAt = Date.now();
  rmSync(DIST_DIR, { recursive: true, force: true });
  mkdirSync(DIST_DIR, { recursive: true });

  const tsFiles = walkFiles(SRC_DIR).filter((file) => file.endsWith('.ts'));
  const compiledJsFiles = [];

  for (const tsFile of tsFiles) {
    const relFromSrc = path.relative(SRC_DIR, tsFile);
    const relPosix = relFromSrc.split(path.sep).join('/');
    const outFile = path.join(DIST_DIR, relFromSrc.replace(/\.ts$/, '.js'));
    mkdirSync(path.dirname(outFile), { recursive: true });

    const source = readFileSync(tsFile, 'utf8');
    const stripped = stripTypeScriptTypes(source, {
      mode: 'strip',
      sourceUrl: relPosix,
    });
    const browserReady = rewriteTsImportSpecifiers(stripped);
    writeFileSync(outFile, browserReady, 'utf8');
    compiledJsFiles.push(outFile);
  }

  const publicFiles = walkFiles(PUBLIC_DIR);
  const copiedAssets = [];
  for (const assetFile of publicFiles) {
    const relFromPublic = path.relative(PUBLIC_DIR, assetFile);
    const destFile = path.join(DIST_DIR, relFromPublic);
    mkdirSync(path.dirname(destFile), { recursive: true });
    copyFileSync(assetFile, destFile);
    copiedAssets.push(destFile);
  }

  // Verify syntax of every emitted JS file in dist/ (including sw.js)
  const allDistJs = walkFiles(DIST_DIR).filter((file) => file.endsWith('.js'));
  for (const jsFile of allDistJs) {
    execFileSync(process.execPath, ['--check', jsFile], { stdio: 'pipe' });
  }

  const allDistFiles = walkFiles(DIST_DIR);
  const totalBytes = allDistFiles.reduce((sum, f) => sum + statSync(f).size, 0);
  const durationMs = Date.now() - startedAt;

  if (!quiet) {
    console.log(
      `[subwatch-local] Built ${compiledJsFiles.length} TS modules, copied ${copiedAssets.length} static assets, syntax-checked ${allDistJs.length} JS files (${(totalBytes / 1024).toFixed(1)} KB) in ${durationMs}ms.`,
    );
  }

  return {
    compiledCount: compiledJsFiles.length,
    copiedAssetsCount: copiedAssets.length,
    checkedJsCount: allDistJs.length,
    totalBytes,
    durationMs,
    distDir: DIST_DIR,
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  buildProject();
}
