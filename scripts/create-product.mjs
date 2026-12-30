import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Generate from the committed template revision, never from untracked local files.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const [name, destination, ...extra] = process.argv.slice(2);
if (!name || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name) || name.length > 40 || !destination || extra.length) {
  console.error('Usage: node scripts/create-product.mjs <lowercase-product-key> <new-output-directory>');
  process.exit(1);
}
const output = resolve(destination);
if (existsSync(output)) {
  throw new Error('Output directory must not already exist.');
}

const paths = [
  'src', 'public', 'nginx', 'docs', 'AGENTS.md', 'README.md',
  '.dockerignore', '.editorconfig', '.gitignore', '.node-version', '.prettierrc',
  'scripts/check-palette-contrast.mjs',
  'Dockerfile', 'angular.json', 'package.json', 'package-lock.json',
  'tsconfig.json', 'tsconfig.app.json', 'tsconfig.spec.json',
  '.github/pull_request_template.md', '.github/workflows/frontend-ci.yml',
  '.github/workflows/template-docs.yml'
];

const temp = mkdtempSync(join(tmpdir(), 'eramesh-front-'));
let created = false;
try {
  const archive = join(temp, 'source.tar');
  const revision = execFileSync('git', ['-C', root, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  execFileSync('git', ['-C', root, 'archive', '--format=tar', '--output=' + archive, revision, '--', ...paths], { stdio: 'inherit' });
  mkdirSync(output); // No recursive mkdir; never overwrite existing files.
  created = true;
  execFileSync('tar', ['-xf', archive, '-C', output], { stdio: 'inherit' });
  const packagePath = join(output, 'package.json');
  const lockPath = join(output, 'package-lock.json');
  const manifest = JSON.parse(readFileSync(packagePath, 'utf8'));
  const lock = JSON.parse(readFileSync(lockPath, 'utf8'));
  if (!lock.packages?.[''] || lock.name !== manifest.name || lock.packages[''].name !== manifest.name) {
    throw new Error('Template manifest and lockfile names disagree.');
  }
  manifest.name = name;
  lock.name = name;
  lock.packages[''].name = name;
  writeFileSync(packagePath, JSON.stringify(manifest, null, 2) + '\n');
  writeFileSync(lockPath, JSON.stringify(lock, null, 2) + '\n');
  console.log(`Generated ${name} from ${revision} at ${output}`);
} catch (error) {
  if (created) rmSync(output, { recursive: true, force: true });
  throw error;
} finally {
  rmSync(temp, { recursive: true, force: true });
}
