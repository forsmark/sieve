/**
 * The scope rules of `verify --affected`, and the guard that holds EXTRA_TESTS
 * to what the tests of this repository read.
 *
 * The first two groups use a sample with sieve's layout: the Vitest projects
 * `server` in src/server and `client` in src/client. Change them when you
 * change the layout in affected.mjs. The guard reads this repository.
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import {
  EXTRA_TESTS,
  PACKAGE,
  PROJECTS,
  projectsOf,
  READS_THE_WHOLE_REPO,
  ruleOf,
  SCRIPT_TESTS,
  SCRIPTS_DIR,
  scopeOf,
} from './affected.mjs';
import { missingEntries, readsIn } from './reads-across.mjs';

const ROOT = join(import.meta.dirname, '../..');

/** A sample workspace: the two projects, which import nothing of each other. */
const SAMPLE = [
  { folder: 'src/server', name: 'server', depends: [] },
  { folder: 'src/client', name: 'client', depends: [] },
];

/** The same, with a client that imports the server, for the rule on dependents. */
const SAMPLE_DEPENDS = [
  { folder: 'src/server', name: 'server', depends: [] },
  { folder: 'src/client', name: 'client', depends: ['server'] },
];

/** A sample map: the server's tests read the client's fonts. */
const SAMPLE_EXTRA = [{ path: /^src\/client\/public\/fonts\//, tests: ['server'] }];

describe('what an affected verify tests', () => {
  it('runs the changed packages and their dependents for a change in one', () => {
    assert.deepEqual(scopeOf(['src/server/index.ts']), {
      packages: 'changed',
      extra: [],
      scripts: false,
    });
  });

  it('runs the tests that EXTRA_TESTS names, beside the changed packages', () => {
    assert.deepEqual(scopeOf(['src/client/public/fonts/a.woff2'], SAMPLE_EXTRA), {
      packages: 'changed',
      extra: ['server'],
      scripts: false,
    });
  });

  it('runs the script tests when scripts changed', () => {
    assert.deepEqual(scopeOf(['scripts/release.mjs']), {
      packages: 'none',
      extra: [],
      scripts: true,
    });
    const both = scopeOf(['src/server/index.ts', 'scripts/verify.mjs']);
    assert.equal(both.packages, 'changed');
    assert.equal(both.scripts, true);
  });

  it('runs nothing for docs, e2e and markdown at the root', () => {
    assert.deepEqual(scopeOf(['docs/guide.md', 'e2e/scenario-swipe.mjs', 'README.md']), {
      packages: 'none',
      extra: [],
      scripts: false,
    });
  });

  it('runs nothing for the specs, the plans, the backlog and the vendored spec checks', () => {
    const files = [
      'openspec/specs/job-browsing/spec.md',
      'openspec/checks.json',
      'plans/rebuild-job-aggregator/plan.md',
      'backlog/config.yml',
      'tools/spec-checks/bin/spec-checks',
      '.agents/skills/openspec-propose/SKILL.md',
      '.impeccable/config.json',
    ];
    assert.deepEqual(scopeOf(files), { packages: 'none', extra: [], scripts: false });
  });

  it('runs everything for a root file that any package may read', () => {
    for (const file of ['pnpm-lock.yaml', 'package.json', 'vitest.config.ts', 'tsconfig.json']) {
      assert.deepEqual(scopeOf([file]), { packages: 'all', extra: [], scripts: true }, file);
    }
  });

  it('runs everything for src/shared, which both projects import', () => {
    assert.equal(scopeOf(['src/shared/api.ts']).packages, 'all');
  });

  it('runs nothing when nothing changed', () => {
    assert.deepEqual(scopeOf([]), { packages: 'none', extra: [], scripts: false });
  });
});

describe('the rule that each changed file matches', () => {
  it('names the package of a file in one', () => {
    assert.deepEqual(ruleOf('src/server/index.ts'), {
      rule: 'package',
      package: 'src/server',
      extra: [],
      scripts: false,
    });
  });

  it('names the script tests for a file in the scripts folder', () => {
    assert.deepEqual(ruleOf('scripts/release.mjs'), { rule: 'scripts', extra: [], scripts: true });
  });

  it('names NO_TESTS for docs', () => {
    assert.deepEqual(ruleOf('docs/guide.md'), { rule: 'no-tests', extra: [], scripts: false });
  });

  it('names the root rule for a root file', () => {
    assert.deepEqual(ruleOf('pnpm-lock.yaml'), { rule: 'root', extra: [], scripts: true });
  });

  it('adds what EXTRA_TESTS names', () => {
    assert.deepEqual(ruleOf('src/client/public/fonts/a.woff2', SAMPLE_EXTRA), {
      rule: 'package',
      package: 'src/client',
      extra: ['server'],
      scripts: false,
    });
    const docs = [{ path: /^docs\/api\//, tests: ['server', SCRIPT_TESTS] }];
    assert.deepEqual(ruleOf('docs/api/a.md', docs), {
      rule: 'no-tests',
      extra: ['server'],
      scripts: true,
    });
  });
});

describe('the Vitest projects that a filter selects', () => {
  it('selects the project of each changed file', () => {
    assert.deepEqual(projectsOf(['...[abc]'], ['src/client/src/App.tsx']), ['client']);
    assert.deepEqual(projectsOf(['...[abc]'], ['src/server/index.ts', 'src/client/index.html']), [
      'client',
      'server',
    ]);
  });

  it('ignores a changed file outside the projects', () => {
    assert.deepEqual(projectsOf(['...[abc]'], ['src/server/index.ts', 'docs/a.md']), ['server']);
  });

  it('adds a filter that names a project', () => {
    assert.deepEqual(projectsOf(['...[abc]', 'server'], ['src/client/src/App.tsx']), [
      'client',
      'server',
    ]);
    assert.deepEqual(projectsOf(['server'], []), ['server']);
  });
});

describe('the projects in affected.mjs', () => {
  const config = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8');
  const names = [...config.matchAll(/\bname:\s*'([^']+)'/g)].map(([, name]) => name).sort();

  it('are the projects of vitest.config.ts', () => {
    assert.deepEqual(PROJECTS.map(({ name }) => name).sort(), names);
  });

  it('each sit in a folder that PACKAGE matches, and that the project includes', () => {
    for (const { folder, name } of PROJECTS) {
      assert.equal(PACKAGE.exec(`${folder}/a.ts`)?.[0], folder, folder);
      assert.ok(config.includes(`'${folder}/`), `vitest.config.ts includes no test of ${name} in ${folder}`);
    }
  });
});

/**
 * Vitest runs both projects from the repository root, so a bare path such as
 * `resolve('src/client/public/icon.png')` reads from the root, wherever its
 * file sits. reads-across.mjs starts a bare call in the package folder and
 * follows climbs only, so it misses such a read. This guard covers it.
 */
const FROM_THE_WORKING_DIRECTORY = /\b(?:resolve|join|read\w*Sync|existsSync|statSync)\(\s*['"`](src\/[^'"`$\s]+)/g;

/** The Vitest projects that verify tests when `path` alone changed, as verify.mjs picks them, or 'all'. */
function projectsRunBy(path, extraTests) {
  const scope = scopeOf([path], extraTests);
  if (scope.packages === 'all') return 'all';
  const filters = scope.packages === 'changed' ? ['...[base]', ...scope.extra] : scope.extra;
  return projectsOf(filters, [path]);
}

/** Each bare read of another folder under src/ whose change would not test the reader. */
function missingReadsFromTheRoot(texts, extraTests = EXTRA_TESTS) {
  const missing = [];
  for (const { file, text } of texts) {
    const home = PACKAGE.exec(file)?.[0];
    const reader = PROJECTS.find(({ folder }) => folder === home)?.name;
    if (!reader) continue;
    for (const [, path] of text.matchAll(FROM_THE_WORKING_DIRECTORY)) {
      if (path.startsWith(`${home}/`)) continue;
      const runs = projectsRunBy(path, extraTests);
      if (runs !== 'all' && !runs.includes(reader)) {
        missing.push(`${file} reads ${path} from the root, and no entry in EXTRA_TESTS runs it`);
      }
    }
  }
  return missing;
}

describe('the guard on bare reads from the root', () => {
  const file = 'src/server/http/app.ts';
  const icon = `return existsSync(built) ? built : resolve('src/client/public/icon.png');`;

  it('fails when a project reads the other project from the root with no entry', () => {
    assert.deepEqual(missingReadsFromTheRoot([{ file, text: icon }], []), [
      `${file} reads src/client/public/icon.png from the root, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('passes when an entry runs the reader', () => {
    assert.deepEqual(missingReadsFromTheRoot([{ file, text: icon }]), []);
    assert.deepEqual(scopeOf(['src/client/public/icon.png']), {
      packages: 'changed',
      extra: ['server'],
      scripts: false,
    });
    assert.deepEqual(projectsRunBy('src/client/public/icon.png', EXTRA_TESTS), ['client', 'server']);
  });

  it('asks nothing of a read in its own project, of src/shared, or of a path in a comment', () => {
    const texts = [
      { file, text: `readFileSync(resolve('src/server/http/a.html'))` },
      { file, text: `readFileSync(resolve('src/shared/api.ts'))` },
      { file: 'src/client/src/api/endpoints.ts', text: '/** Every route in `src/server/http/app.ts`. */' },
    ];
    assert.deepEqual(missingReadsFromTheRoot(texts, []), []);
  });
});

describe('the guard on reads across packages', () => {
  it('fails when a test reads another package with no entry', () => {
    const file = 'src/client/src/new.test.ts';
    const text = `readFileSync(join(__dirname, '../../server/schema.sql'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA), [
      `${file} reads src/server/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('fails when a test reads a doc with no entry', () => {
    const file = 'src/client/src/new.test.ts';
    const text = `readFileSync(resolve(__dirname, '../../../docs/deploy.md'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA), [
      `${file} reads docs/deploy.md, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('passes when an entry runs the reader', () => {
    const file = 'src/server/og.test.ts';
    const text = `readFileSync(join(__dirname, '../client/public/fonts/a.woff2'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA), []);
  });

  it('fails when a test climbs to the root and READS_THE_WHOLE_REPO lacks it', () => {
    const file = 'src/server/new.test.ts';
    const text = `const ROOT = join(__dirname, '..', '..');`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA), [
      `${file} climbs to the repository root, and READS_THE_WHOLE_REPO lacks it`,
    ]);
  });

  it('fails when a script test reads a package', () => {
    const file = `${SCRIPTS_DIR}/new.test.mjs`;
    const text = `readFileSync(join(ROOT, 'src/client/index.html'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA), [
      `${file} reads src/client/index.html, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('asks nothing of a read of a package that the reader depends on', () => {
    const file = 'src/client/src/new.test.ts';
    const text = `join(__dirname, '../../server/fixtures')`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE_DEPENDS, []), []);
  });

  it('asks nothing of a read of src/shared, as a change there runs every test', () => {
    const file = 'src/client/src/new.test.ts';
    const text = `import type { StatusDto } from '../../shared/api';`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, []), []);
  });

  it('sees every way a read is written', () => {
    const home = 'src/client/src/new.test.ts';
    const reads = (text, file = home) => readsIn(file, text).reads;
    assert.deepEqual(reads(`resolve('../server/src')`), ['src/server/src']);
    assert.deepEqual(reads('`${__dirname}/../../../docs/a.md`'), ['docs/a.md']);
    assert.deepEqual(reads(`join(__dirname, '..', '../server/a.ts')`), ['src/server/a.ts']);
    assert.deepEqual(reads(`join(ROOT, 'src/server')`), ['src/server']);
    assert.deepEqual(reads(`import a from '../../server/a.svg?url'`), ['src/server/a.svg']);
  });

  it('asks nothing of a read inside the package, or of the git-ignored .env', () => {
    const file = 'src/client/src/new.test.ts';
    assert.deepEqual(readsIn(file, `join(__dirname, '../index.html')`).reads, []);
    assert.deepEqual(readsIn(file, `join(__dirname, '../../../.env')`).reads, []);
  });
});

/** Every file in the checkout, tracked or new, that git does not ignore. */
function checkoutFiles() {
  const result = spawnSync(
    'git',
    ['ls-files', '-z', '--cached', '--others', '--exclude-standard'],
    { cwd: ROOT, encoding: 'utf8' },
  );
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout.split('\0').filter(Boolean);
}

const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const THIS_FILE = relative(ROOT, import.meta.filename);

/** The files whose reads a test run follows: the code of each package, and the script tests. */
function readers(files) {
  return files.filter(
    (file) =>
      (PACKAGE.test(file) && CODE.test(file)) ||
      // This file's own examples of a read are no reads.
      (SCRIPTS_DIR !== null &&
        file.startsWith(`${SCRIPTS_DIR}/`) &&
        file.endsWith('.test.mjs') &&
        file !== THIS_FILE),
  );
}

describe('a test in this repository that reads across packages', () => {
  const files = checkoutFiles();
  // The packages here are the Vitest projects, which have no package.json of their own.
  const workspace = PROJECTS;

  it('has an entry that runs it, for every read', () => {
    const texts = readers(files).map((file) => ({
      file,
      text: readFileSync(join(ROOT, file), 'utf8'),
    }));
    assert.deepEqual(missingEntries(texts, workspace), []);
  });

  it('has an entry that runs it, for every bare read from the root', () => {
    const texts = readers(files).map((file) => ({
      file,
      text: readFileSync(join(ROOT, file), 'utf8'),
    }));
    assert.deepEqual(missingReadsFromTheRoot(texts), []);
  });

  it('is listed in READS_THE_WHOLE_REPO only when it climbs to the root', () => {
    for (const file of READS_THE_WHOLE_REPO) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      assert.equal(readsIn(file, text).climbsToRoot, true, file);
    }
  });

  it('is named in EXTRA_TESTS only by a package that exists', () => {
    const names = new Set([...workspace.map(({ name }) => name), SCRIPT_TESTS]);
    for (const { tests } of EXTRA_TESTS) {
      for (const test of tests) assert.ok(names.has(test), test);
    }
  });
});
