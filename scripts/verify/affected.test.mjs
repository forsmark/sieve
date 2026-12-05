/**
 * The scope rules of `verify --affected`, and the guard that holds EXTRA_TESTS
 * to what the tests of this repository read.
 *
 * The groups of the sample workspace and of the sample projects pass in any
 * repository with the template's PACKAGE and SCRIPTS_DIR. They pass `null` or
 * the sample projects for PROJECTS, so they pass whatever PROJECTS says. Change
 * them when you change PACKAGE or SCRIPTS_DIR. The last group reads this
 * repository. Keep each test, and keep the next line: the fstack audit reads
 * it to tell this copy from an older one. The line is a hash of the
 * template's code, without its comments. When you merge in a newer template,
 * take its line too.
 * fstack template 922139d383c6
 */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { describe, it } from 'node:test';
import {
  EXTRA_TESTS,
  PACKAGE,
  packageOf,
  PROJECTS,
  READS_THE_WHOLE_REPO,
  ruleOf,
  SCRIPT_TESTS,
  SCRIPTS_DIR,
  scopeOf,
  TEST_FILE,
  TESTS_RUN_FROM,
} from './affected.mjs';
import { missingEntries, readsIn } from './reads-across.mjs';

const ROOT = join(import.meta.dirname, '../..');

/** A sample workspace: two apps that both depend on one package. */
const SAMPLE = [
  { folder: 'packages/core', name: '@acme/core', depends: [] },
  { folder: 'apps/web', name: '@acme/web', depends: ['@acme/core'] },
  { folder: 'apps/api', name: '@acme/api', depends: ['@acme/core'] },
];

/** A sample map: the API's tests read the web app's fonts. */
const SAMPLE_EXTRA = [{ path: /^apps\/web\/public\/fonts\//, tests: ['@acme/api'] }];

/**
 * A sample of test projects with no package.json of their own: the Vitest
 * projects of one package, run from the root. Both load the shared code, and
 * the server project holds the tests of src/shared.
 */
const SAMPLE_PROJECTS = [
  { folder: 'src/client', runs: ['client'] },
  { folder: 'src/server', runs: ['server'] },
  { folder: 'src/shared', runs: ['client', 'server'], tests: ['server'] },
  { folder: 'src/client/legacy', runs: ['legacy'] },
];

/** The sample projects without `tests`, so the tests of each folder run in each project of `runs`. */
const SAMPLE_PROJECTS_RUNS_ONLY = SAMPLE_PROJECTS.map(({ folder, runs }) => ({ folder, runs }));

/** The names of a test file in the samples: Vitest's default, `*.{test,spec}.?(c|m)[jt]s?(x)`. */
const SAMPLE_TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

/** A sample map for the projects: the server's tests read the client's icons. */
const SAMPLE_PROJECT_EXTRA = [{ path: /^src\/client\/public\//, tests: ['server'] }];

describe('what an affected verify tests', () => {
  it('runs the changed packages and their dependents for a change in one', () => {
    assert.deepEqual(scopeOf(['packages/core/src/index.ts'], EXTRA_TESTS, null), {
      packages: 'changed',
      extra: [],
      scripts: false,
    });
  });

  it('runs the tests that EXTRA_TESTS names, beside the changed packages', () => {
    assert.deepEqual(scopeOf(['apps/web/public/fonts/a.woff2'], SAMPLE_EXTRA, null), {
      packages: 'changed',
      extra: ['@acme/api'],
      scripts: false,
    });
  });

  it('runs the script tests when scripts changed', () => {
    assert.deepEqual(scopeOf(['scripts/release.mjs'], EXTRA_TESTS, null), {
      packages: 'none',
      extra: [],
      scripts: true,
    });
    const both = scopeOf(['packages/core/src/index.ts', 'scripts/verify.mjs'], EXTRA_TESTS, null);
    assert.equal(both.packages, 'changed');
    assert.equal(both.scripts, true);
  });

  it('runs nothing for docs, e2e and markdown at the root', () => {
    assert.deepEqual(scopeOf(['docs/guide.md', 'e2e/tests/home.spec.ts', 'README.md'], EXTRA_TESTS, null), {
      packages: 'none',
      extra: [],
      scripts: false,
    });
  });

  it('runs everything for a root file that any package may read', () => {
    for (const file of ['pnpm-lock.yaml', 'package.json', 'turbo.json', 'tsconfig.base.json']) {
      assert.deepEqual(scopeOf([file], EXTRA_TESTS, null), { packages: 'all', extra: [], scripts: true }, file);
    }
  });

  it('runs everything for a file beside the packages but in none of them', () => {
    assert.equal(scopeOf(['packages/README.md'], EXTRA_TESTS, null).packages, 'all');
  });

  it('runs nothing when nothing changed', () => {
    assert.deepEqual(scopeOf([], EXTRA_TESTS, null), { packages: 'none', extra: [], scripts: false });
  });
});

describe('the rule that each changed file matches', () => {
  it('names the package of a file in one', () => {
    assert.deepEqual(ruleOf('packages/core/src/index.ts', EXTRA_TESTS, null), {
      rule: 'package',
      package: 'packages/core',
      extra: [],
      scripts: false,
    });
  });

  it('names the script tests for a file in the scripts folder', () => {
    assert.deepEqual(ruleOf('scripts/release.mjs', EXTRA_TESTS, null), { rule: 'scripts', extra: [], scripts: true });
  });

  it('names NO_TESTS for docs', () => {
    assert.deepEqual(ruleOf('docs/guide.md', EXTRA_TESTS, null), { rule: 'no-tests', extra: [], scripts: false });
  });

  it('names the root rule for a root file', () => {
    assert.deepEqual(ruleOf('pnpm-lock.yaml', EXTRA_TESTS, null), { rule: 'root', extra: [], scripts: true });
  });

  it('adds what EXTRA_TESTS names', () => {
    assert.deepEqual(ruleOf('apps/web/public/fonts/a.woff2', SAMPLE_EXTRA, null), {
      rule: 'package',
      package: 'apps/web',
      extra: ['@acme/api'],
      scripts: false,
    });
    const docs = [{ path: /^docs\/api\//, tests: ['@acme/api', SCRIPT_TESTS] }];
    assert.deepEqual(ruleOf('docs/api/a.md', docs, null), {
      rule: 'no-tests',
      extra: ['@acme/api'],
      scripts: true,
    });
  });
});

describe('the guard on reads across packages', () => {
  it('fails when a test reads another package with no entry', () => {
    const file = 'apps/web/src/test/new.test.ts';
    const text = `readFileSync(join(__dirname, '../../../api/src/schema.sql'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), [
      `${file} reads apps/api/src/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('fails when a test reads a doc with no entry', () => {
    const file = 'apps/web/src/test/new.test.ts';
    const text = `readFileSync(resolve(__dirname, '../../../../docs/deploy.md'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), [
      `${file} reads docs/deploy.md, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('passes when an entry runs the reader', () => {
    const file = 'apps/api/src/og.test.ts';
    const text = `readFileSync(join(__dirname, '../../web/public/fonts/a.woff2'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), []);
  });

  it('fails when a test climbs to the root and READS_THE_WHOLE_REPO lacks it', () => {
    const file = 'packages/core/src/test/new.test.ts';
    const text = `const ROOT = join(__dirname, '..', '..', '..', '..');`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), [
      `${file} climbs to the repository root, and READS_THE_WHOLE_REPO lacks it`,
    ]);
  });

  it('fails when a script test reads a package', () => {
    const file = `${SCRIPTS_DIR}/new.test.mjs`;
    const text = `readFileSync(join(ROOT, 'apps/web/index.html'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), [
      `${file} reads apps/web/index.html, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('asks nothing of a read of a package that the reader depends on', () => {
    const file = 'apps/web/src/test/new.test.ts';
    const text = `join(__dirname, '../../../../packages/core/src/fixtures')`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), []);
  });

  it('sees every way a read is written', () => {
    const home = 'apps/web/src/test/new.test.ts';
    const reads = (text, file = home) => readsIn(file, text, 'package', null).reads;
    assert.deepEqual(reads(`resolve('../../packages/core/src')`), ['packages/core/src']);
    assert.deepEqual(reads('`${__dirname}/../../../../docs/a.md`'), ['docs/a.md']);
    assert.deepEqual(reads(`join(__dirname, '..', '..', '../api/src/a.ts')`), [
      'apps/api/src/a.ts',
    ]);
    assert.deepEqual(reads(`join(ROOT, 'apps/api/src')`), ['apps/api/src']);
    assert.deepEqual(reads(`import a from '../../../api/src/a.svg?url'`), ['apps/api/src/a.svg']);
  });

  it('starts a bare read at the repository root when the runner runs there', () => {
    const file = 'apps/api/src/icon.ts';
    const text = `readFileSync(resolve('apps/web/public/icon.png'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'root', null), [
      `${file} reads apps/web/public/icon.png, and no entry in EXTRA_TESTS runs it`,
    ]);
    // From the package's folder, the same call reads the API's own file.
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), []);
  });

  it('starts a bare read in a script test at the repository root, in both settings', () => {
    // `node --test` runs the script tests from the root, whatever TESTS_RUN_FROM says.
    const file = `${SCRIPTS_DIR}/release.test.mjs`;
    for (const mode of ['package', 'root']) {
      const reads = (text) => readsIn(file, text, mode, null).reads;
      assert.deepEqual(missingEntries([{ file, text: `readFileSync('docs/changelog.md')` }], SAMPLE, SAMPLE_EXTRA, mode, null), [
        `${file} reads docs/changelog.md, and no entry in EXTRA_TESTS runs it`,
      ], mode);
      assert.deepEqual(reads(`existsSync('apps/web/index.html')`), ['apps/web/index.html'], mode);
      // A read of its own folder is no read across, and a climb from the root leaves the repository.
      assert.deepEqual(reads(`readFileSync('${SCRIPTS_DIR}/fixtures/a.json')`), [], mode);
      assert.deepEqual(reads(`resolve('../docs/a.md')`), [], mode);
      // A climb from the file's own folder still starts there.
      assert.deepEqual(reads(`join(import.meta.dirname, '../docs/a.md')`), ['docs/a.md'], mode);
      // A script test that reads the root lists its own reads, so it needs no READS_THE_WHOLE_REPO.
      assert.equal(readsIn(file, `readdirSync('.')`, mode, null).climbsToRoot, true, mode);
      assert.deepEqual(missingEntries([{ file, text: `readdirSync('.')` }], SAMPLE, SAMPLE_EXTRA, mode, null), [], mode);
    }
  });

  it('passes a bare read from the root when an entry runs the reader', () => {
    const file = 'apps/api/src/og.ts';
    const text = `readFileSync('./apps/web/public/fonts/a.woff2')`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'root', null), []);
  });

  it('sees every way a bare read from the root is written', () => {
    const file = 'apps/api/src/server.ts';
    const reads = (text) => readsIn(file, text, 'root', null).reads;
    assert.deepEqual(reads(`path.resolve('apps/web/public')`), ['apps/web/public']);
    assert.deepEqual(reads(`existsSync("docs/a.md")`), ['docs/a.md']);
    assert.deepEqual(reads('readFileSync(`packages/core/src/a.sql`)'), ['packages/core/src/a.sql']);
    // A climb from the root leaves the repository, and a climb from the file's folder stays as it was.
    assert.deepEqual(reads(`resolve('../apps/web')`), []);
    assert.deepEqual(reads(`join(__dirname, '../../web/index.html')`), ['apps/web/index.html']);
    // A read of its own package, a module, a variable path or an absolute path is no read across.
    assert.deepEqual(reads(`resolve('apps/api/src/schema.sql')`), []);
    assert.deepEqual(reads(`require.resolve('vitest/config')`), []);
    assert.deepEqual(reads(`import.meta.resolve('react/jsx-runtime')`), []);
    assert.deepEqual(reads('resolve(`apps/${name}/a.png`)'), []);
    assert.deepEqual(reads(`readFileSync('/etc/hosts')`), []);
    assert.deepEqual(reads(`readFileSync('file:///tmp/a')`), []);
  });

  it('counts a bare read of the working folder as a climb to the root when the runner runs there', () => {
    const file = 'apps/api/src/server.ts';
    assert.equal(readsIn(file, `readdirSync('.')`, 'root', null).climbsToRoot, true);
    assert.equal(readsIn(file, `readdirSync('.')`, 'package', null).climbsToRoot, false);
    // A promise's resolve('.') looks the same as path.resolve('.'), so it counts as no read.
    assert.equal(readsIn(file, `resolve('.')`, 'root', null).climbsToRoot, false);
    // From the root, a bare climb leaves the repository, so it reaches no root.
    assert.equal(readsIn(file, `resolve('../..')`, 'root', null).climbsToRoot, false);
    assert.equal(readsIn('apps/api/x.ts', `resolve('../..')`, 'package', null).climbsToRoot, true);
  });

  it('sees the async calls of fs, also through fs.promises', () => {
    const file = 'apps/api/src/server.ts';
    const root = (text) => readsIn(file, text, 'root', null).reads;
    for (const call of [
      'readFile',
      'readdir',
      'stat',
      'lstat',
      'access',
      'open',
      'opendir',
      'createReadStream',
      'fs.promises.readFile',
      'fsp.stat',
    ]) {
      assert.deepEqual(root(`await ${call}('apps/web/public/icon.png')`), ['apps/web/public/icon.png'], call);
    }
    // A bare climb in an async call starts from the working folder too.
    assert.deepEqual(readsIn(file, `readFile('../web/a.png')`, 'package', null).reads, ['apps/web/a.png']);
  });

  it('takes a call on another object, such as window.open, for no read', () => {
    const file = 'apps/api/src/server.ts';
    const root = (text) => readsIn(file, text, 'root', null).reads;
    for (const text of [
      `window.open('docs/help')`,
      `router.open('x')`,
      `dialog.open('docs/a.md')`,
      `this.stat('docs/a.md')`,
      `page.access('docs/a.md')`,
      `client.readFile('docs/a.md')`,
      `window\n  .open('docs/help')`,
      `window?.open('docs/help')`,
      `Promise.resolve('docs/a.md')`,
    ]) {
      assert.deepEqual(root(text), [], text);
    }
    // A path that climbs still counts, from the file's own folder.
    assert.deepEqual(readsIn('apps/api/src/a.test.ts', `window.open('../../web/help')`, 'package', null).reads, [
      'apps/web/help',
    ]);
  });

  it('sees a call made on fs or path under any name, or on the result of a call', () => {
    const file = 'apps/api/src/server.ts';
    const root = (text) => readsIn(file, text, 'root', null).reads;
    for (const call of [
      'open',
      'fs.open',
      'fsp.open',
      'promises.open',
      'fs.promises.open',
      'fs.readFileSync',
      "require('fs').readFileSync",
      "require('node:fs').readFileSync",
      "(await import('fs')).readFileSync",
      'fs\n  .readFileSync',
      'fs\n  .promises.readFile',
      'fs.default.readFileSync',
      'fs?.readFileSync',
      'this.fs.readFile',
      'nodeFs.readFileSync',
      'fsPromises.readFile',
      '_fs.readFileSync',
      'fse.readFileSync',
      'memfs.readFileSync',
      'path.resolve',
      'path.posix.resolve',
      'path.win32.resolve',
    ]) {
      assert.deepEqual(root(`await ${call}('docs/a.md')`), ['docs/a.md'], call);
    }
    // A bare climb in such a call starts from the working folder.
    assert.deepEqual(readsIn(file, `path.posix.resolve('../web/a.json')`, 'package', null).reads, ['apps/web/a.json']);
  });

  it('follows a climb that is not at the start of the path', () => {
    const file = 'apps/api/src/server.ts';
    for (const mode of ['package', 'root']) {
      // From the file's folder, in both settings.
      assert.deepEqual(readsIn(file, `join(__dirname, './../../web/a.png')`, mode, null).reads, ['apps/web/a.png'], mode);
      assert.deepEqual(readsIn(file, `join(__dirname, 'x/../../../web/a.png')`, mode, null).reads, ['apps/web/a.png'], mode);
    }
    // A bare call starts from the working folder.
    assert.deepEqual(readsIn(file, `readFileSync('./../web/a.png')`, 'package', null).reads, ['apps/web/a.png']);
    assert.deepEqual(readsIn(file, `readFileSync('apps/api/../web/a.png')`, 'root', null).reads, ['apps/web/a.png']);
    assert.deepEqual(readsIn(file, `readFileSync('src/../../web/a.png')`, 'package', null).reads, ['apps/web/a.png']);
  });

  it('starts require.resolve and import.meta.resolve at the file, in both settings', () => {
    const file = 'apps/api/src/server.ts';
    for (const mode of ['package', 'root']) {
      assert.deepEqual(readsIn(file, `require.resolve('../../web/a.png')`, mode, null).reads, ['apps/web/a.png'], mode);
      assert.deepEqual(readsIn(file, `import.meta.resolve('../../web/a.png')`, mode, null).reads, ['apps/web/a.png'], mode);
    }
  });

  it("takes a promise's resolve for no read", () => {
    const file = 'apps/api/src/server.ts';
    for (const text of [`resolve('e2e')`, `resolve('.')`, `resolve('v1.2')`, `resolve('done')`]) {
      assert.deepEqual(readsIn(file, text, 'root', null), { reads: [], climbsToRoot: false }, text);
    }
    // Another call takes a bare name as a path.
    assert.deepEqual(readsIn(file, `existsSync('e2e')`, 'root', null).reads, ['e2e']);
    assert.deepEqual(readsIn(file, `resolve('README.md')`, 'root', null).reads, ['README.md']);
  });

  it('names a package folder that has no package.json, as no filter can select it', () => {
    const file = 'apps/docs/src/a.test.ts';
    const text = `readFileSync(join(__dirname, '../../web/public/fonts/a.woff2'))`;
    assert.deepEqual(missingEntries([{ file, text }], SAMPLE, SAMPLE_EXTRA, 'package', null), [
      `${file} reads apps/web/public/fonts/a.woff2, and apps/docs has no package.json, so no ` +
        'filter selects its tests. Give it one, or name the test projects in PROJECTS.',
    ]);
    // A read of a root file runs every test, so it needs no name.
    const root = `readFileSync(join(__dirname, '../../../tsconfig.base.json'))`;
    assert.deepEqual(missingEntries([{ file, text: root }], SAMPLE, SAMPLE_EXTRA, 'package', null), []);
  });

  it('names a file outside every package, as no filter can select it', () => {
    const file = 'tools/x.test.ts';
    assert.deepEqual(
      missingEntries([{ file, text: `readFileSync('apps/web/a.png')` }], SAMPLE, SAMPLE_EXTRA, 'root', null),
      [
        `${file} reads apps/web/a.png, and ${file} is in no package, so no filter selects it. ` +
          'Move it into a package, or name the test projects in PROJECTS.',
      ],
    );
    // A read of a root file runs every test, so it needs no package.
    assert.deepEqual(
      missingEntries([{ file, text: `readFileSync('tsconfig.base.json')` }], SAMPLE, SAMPLE_EXTRA, 'root', null),
      [],
    );
  });

  it('starts a bare read of a file outside every package at the repository root', () => {
    for (const mode of ['package', 'root']) {
      assert.deepEqual(
        readsIn('tools/x.test.ts', `readFileSync('a.json')`, mode, null),
        { reads: ['a.json'], climbsToRoot: false },
        mode,
      );
    }
  });

  it('refuses a TESTS_RUN_FROM it does not know', () => {
    assert.throws(() => readsIn('apps/api/src/a.ts', '', 'cwd', null), /TESTS_RUN_FROM/);
  });

  it('asks nothing of a read inside the package, or of the git-ignored .env', () => {
    const file = 'apps/web/src/test/new.test.ts';
    assert.deepEqual(readsIn(file, `join(__dirname, '../../index.html')`, 'package', null).reads, []);
    assert.deepEqual(readsIn(file, `join(__dirname, '../../../../.env')`, 'package', null).reads, []);
  });
});

describe('what an affected verify tests, with test projects that have no package.json', () => {
  const scope = (files, extra = []) => scopeOf(files, extra, SAMPLE_PROJECTS);

  it('runs the projects that a change in a project folder runs, by name', () => {
    assert.deepEqual(scope(['src/client/src/app.tsx']), {
      packages: 'none',
      extra: ['client'],
      scripts: false,
    });
    assert.deepEqual(scope(['src/shared/date.ts']).extra, ['client', 'server']);
    assert.deepEqual(scope(['src/client/a.ts', 'src/server/b.ts']).extra, ['client', 'server']);
  });

  it('takes the deepest folder that holds the file', () => {
    assert.deepEqual(scope(['src/client/legacy/a.ts']).extra, ['legacy']);
    assert.deepEqual(scope(['src/client/legacy.ts']).extra, ['client']);
  });

  it('adds the projects that EXTRA_TESTS names', () => {
    assert.deepEqual(scope(['src/client/public/icon.png'], SAMPLE_PROJECT_EXTRA).extra, [
      'client',
      'server',
    ]);
  });

  it('runs every project for a file in no project folder, such as the config', () => {
    for (const file of ['vitest.config.ts', 'package.json', 'src/main.ts']) {
      assert.deepEqual(scope([file]), { packages: 'all', extra: [], scripts: SCRIPTS_DIR !== null }, file);
    }
  });

  it('runs no project for docs, and the script tests for scripts', () => {
    assert.deepEqual(scope(['docs/guide.md', 'README.md']), {
      packages: 'none',
      extra: [],
      scripts: false,
    });
    if (SCRIPTS_DIR !== null) {
      assert.deepEqual(scope([`${SCRIPTS_DIR}/release.mjs`]), {
        packages: 'none',
        extra: [],
        scripts: true,
      });
    }
  });

  it('names the folder and its projects in the rule of a file', () => {
    assert.deepEqual(ruleOf('src/shared/date.ts', SAMPLE_PROJECT_EXTRA, SAMPLE_PROJECTS), {
      rule: 'project',
      folder: 'src/shared',
      projects: ['client', 'server'],
      extra: [],
      scripts: false,
    });
    assert.deepEqual(ruleOf('src/client/public/a.png', SAMPLE_PROJECT_EXTRA, SAMPLE_PROJECTS), {
      rule: 'project',
      folder: 'src/client',
      projects: ['client'],
      extra: ['server'],
      scripts: false,
    });
    assert.equal(packageOf('src/client/legacy/a.ts', SAMPLE_PROJECTS), 'src/client/legacy');
    assert.equal(packageOf('src/main.ts', SAMPLE_PROJECTS), undefined);
  });
});

describe('the guard on reads across test projects that have no package.json', () => {
  // No manifests: the guard reads the projects from PROJECTS alone.
  const missing = (file, text, testsRunFrom = 'root') =>
    missingEntries([{ file, text }], null, SAMPLE_PROJECT_EXTRA, testsRunFrom, SAMPLE_PROJECTS, SAMPLE_TEST_FILE);

  it('fails when a test reads another project with no entry', () => {
    const file = 'src/client/src/schema.test.ts';
    assert.deepEqual(missing(file, `readFileSync('src/server/schema.sql')`), [
      `${file} reads src/server/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
    assert.deepEqual(missing(file, `readFileSync(join(__dirname, '../../server/schema.sql'))`), [
      `${file} reads src/server/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('passes when an entry runs the reader', () => {
    const file = 'src/server/og.test.ts';
    assert.deepEqual(missing(file, `readFileSync('src/client/public/icon.png')`), []);
  });

  it('passes a read of a folder whose change runs the reader', () => {
    const file = 'src/client/src/date.test.ts';
    assert.deepEqual(missing(file, `readFileSync('src/shared/fixtures/dates.json')`), []);
  });

  it('asks that a change to the read runs every project that runs the tests of the reader', () => {
    // Without tests, the tests of src/shared run in client and server, so both must run.
    const file = 'src/shared/load.ts';
    const runsOnly = (text) =>
      missingEntries([{ file, text }], null, SAMPLE_PROJECT_EXTRA, 'root', SAMPLE_PROJECTS_RUNS_ONLY, SAMPLE_TEST_FILE);
    assert.deepEqual(runsOnly(`readFileSync('src/client/public/icon.png')`), []);
    assert.deepEqual(runsOnly(`readFileSync('src/server/schema.sql')`), [
      `${file} reads src/server/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('holds a file only to the projects that tests names for its folder', () => {
    // src/shared runs client and server, and only server runs its tests.
    const file = 'src/shared/date.test.ts';
    assert.deepEqual(missing(file, `readFileSync('src/server/fixtures/a.json')`), []);
    assert.deepEqual(
      missingEntries(
        [{ file, text: `readFileSync(join(__dirname, '../server/fixtures/a.json'))` }],
        null,
        [],
        'root',
        SAMPLE_PROJECTS,
        SAMPLE_TEST_FILE,
      ),
      [],
    );
    // A change to src/client runs only client, which runs no test of src/shared.
    assert.deepEqual(missing(file, `readFileSync('src/client/fixtures/a.json')`), [
      `${file} reads src/client/fixtures/a.json, and no entry in EXTRA_TESTS runs it`,
    ]);
    // A folder without tests still holds its files to each project of runs.
    const client = 'src/client/src/schema.test.ts';
    assert.deepEqual(missing(client, `readFileSync('src/server/fixtures/a.json')`), [
      `${client} reads src/server/fixtures/a.json, and no entry in EXTRA_TESTS runs it`,
    ]);
  });

  it('holds a test file to tests, and the other code of its folder to runs', () => {
    // Both projects load src/shared, so a change to what its code reads must run both.
    const read = `readFileSync('src/server/fixtures/a.json')`;
    const guard = (file, testFile = SAMPLE_TEST_FILE) =>
      missingEntries([{ file, text: read }], null, [], 'root', SAMPLE_PROJECTS, testFile);
    assert.deepEqual(guard('src/shared/date.test.ts'), []);
    assert.deepEqual(guard('src/shared/view.spec.tsx'), []);
    assert.deepEqual(guard('src/shared/load.test.mts'), []);
    for (const file of ['src/shared/load.ts', 'src/shared/test-utils.ts', 'src/shared/date.test.ts.snap']) {
      assert.deepEqual(guard(file), [`${file} reads src/server/fixtures/a.json, and no entry in EXTRA_TESTS runs it`], file);
    }
    // Another runner's names: with them, a .test.ts file is code.
    assert.deepEqual(guard('src/shared/date_test.ts', /_test\.ts$/), []);
    assert.deepEqual(guard('src/shared/date.test.ts', /_test\.ts$/), [
      'src/shared/date.test.ts reads src/server/fixtures/a.json, and no entry in EXTRA_TESTS runs it',
    ]);
  });

  it('holds a file to runs when tests is empty or no list', () => {
    // The repository group refuses such a tests. The guard alone still asks for every project of runs.
    const file = 'src/shared/date.test.ts';
    for (const tests of [[], 'server']) {
      const projects = SAMPLE_PROJECTS.map((entry) => (entry.folder === 'src/shared' ? { ...entry, tests } : entry));
      assert.deepEqual(
        missingEntries(
          [{ file, text: `readFileSync('src/server/fixtures/a.json')` }],
          null,
          [],
          'root',
          projects,
          SAMPLE_TEST_FILE,
        ),
        [`${file} reads src/server/fixtures/a.json, and no entry in EXTRA_TESTS runs it`],
        JSON.stringify(tests),
      );
    }
  });

  it('takes the tests of each entry of a folder, and its runs when it has no tests', () => {
    // Two entries share src/shared, and only the second names tests.
    const projects = [
      { folder: 'src/client', runs: ['client'] },
      { folder: 'src/server', runs: ['server'] },
      { folder: 'src/shared', runs: ['client'] },
      { folder: 'src/shared', runs: ['server'], tests: ['server'] },
    ];
    const file = 'src/shared/date.test.ts';
    assert.deepEqual(
      missingEntries(
        [{ file, text: `readFileSync('src/server/fixtures/a.json')` }],
        null,
        [],
        'root',
        projects,
        SAMPLE_TEST_FILE,
      ),
      [`${file} reads src/server/fixtures/a.json, and no entry in EXTRA_TESTS runs it`],
    );
  });

  it('passes a read of a file in no project, which runs every project', () => {
    assert.deepEqual(missing('src/client/src/a.test.ts', `readFileSync('vitest.config.ts')`), []);
  });

  it('counts a read of a deeper project folder inside its own as a read across', () => {
    // A change in src/client/legacy runs only legacy, so the client test needs an entry.
    const file = 'src/client/a.test.ts';
    assert.deepEqual(missing(file, `readFileSync('src/client/legacy/fixture.json')`), [
      `${file} reads src/client/legacy/fixture.json, and no entry in EXTRA_TESTS runs it`,
    ]);
    assert.deepEqual(missing(file, `readFileSync(join(__dirname, './legacy/../legacy/a.json'))`), [
      `${file} reads src/client/legacy/a.json, and no entry in EXTRA_TESTS runs it`,
    ]);
    // From the deeper folder, a read of the folder around it leaves it too.
    assert.deepEqual(missing('src/client/legacy/a.test.ts', `readFileSync('src/client/b.json')`), [
      'src/client/legacy/a.test.ts reads src/client/b.json, and no entry in EXTRA_TESTS runs it',
    ]);
    // Inside its own folder, a read stays home.
    assert.deepEqual(missing(file, `readFileSync('src/client/public/icon.png')`), []);
  });

  it('holds the reads of a file in no project folder to every project', () => {
    // Such as a setup file that every project loads.
    const file = 'test/setup.ts';
    assert.deepEqual(missing(file, `readFileSync('src/server/schema.sql')`), [
      `${file} reads src/server/schema.sql, and no entry in EXTRA_TESTS runs it`,
    ]);
    assert.deepEqual(missing(file, `readFileSync('docs/a.md')`), [
      `${file} reads docs/a.md, and no entry in EXTRA_TESTS runs it`,
    ]);
    // A change to a file in no project folder runs every project.
    assert.deepEqual(missing(file, `readFileSync('fixtures/a.json')`), []);
    const all = [{ path: /^docs\//, tests: ['client', 'server', 'legacy'] }];
    assert.deepEqual(
      missingEntries([{ file, text: `readFileSync('docs/a.md')` }], null, all, 'root', SAMPLE_PROJECTS, SAMPLE_TEST_FILE),
      [],
    );
  });

  it('keeps a bare read inside the project when the runner runs in its folder', () => {
    const file = 'src/client/src/a.test.ts';
    assert.deepEqual(readsIn(file, `readFileSync('public/icon.png')`, 'package', SAMPLE_PROJECTS).reads, []);
    assert.deepEqual(readsIn(file, `readFileSync('public/icon.png')`, 'root', SAMPLE_PROJECTS).reads, [
      'public/icon.png',
    ]);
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

/**
 * The folder, the name and the workspace dependencies of each package. Only
 * `dependencies` and `devDependencies` count. A runner that follows more kinds
 * selects more tests, so the guard can only ask for an entry too many.
 */
function manifests(files) {
  const MANIFEST = '/package.json';
  const all = files
    .filter((file) => file.endsWith(MANIFEST))
    .map((file) => ({ file, folder: file.slice(0, -MANIFEST.length) }))
    // A manifest at the top of a package. A fixture deeper inside it is no package.
    .filter(({ file, folder }) => PACKAGE.exec(file)?.[0] === folder)
    .map(({ file, folder }) => ({
      folder,
      ...JSON.parse(readFileSync(join(ROOT, file), 'utf8')),
    }));
  const names = new Set(all.map(({ name }) => name));
  return all.map(({ folder, name, dependencies, devDependencies }) => ({
    folder,
    name,
    depends: Object.keys({ ...dependencies, ...devDependencies }).filter((dep) => names.has(dep)),
  }));
}

const CODE = /\.(ts|tsx|mts|cts|js|jsx|mjs|cjs)$/;
const THIS_FILE = relative(ROOT, import.meta.filename);

/** The files whose reads a test run follows: the code of each package, and the script tests. */
function readers(files) {
  return files.filter(
    (file) =>
      (packageOf(file) !== undefined && CODE.test(file)) ||
      // With PROJECTS set, also the code in no project folder, such as a setup file
      // that every project loads. Its reads must run every project.
      (PROJECTS !== null && ruleOf(file).rule === 'root' && CODE.test(file)) ||
      // This file's own examples of a read are no reads.
      (SCRIPTS_DIR !== null &&
        file.startsWith(`${SCRIPTS_DIR}/`) &&
        file.endsWith('.test.mjs') &&
        file !== THIS_FILE),
  );
}

describe('a test in this repository that reads across packages', () => {
  const files = checkoutFiles();
  // With PROJECTS set, the guard reads the projects from it, and needs no manifests.
  const workspace = PROJECTS ? null : manifests(files);

  it('has an entry that runs it, for every read', () => {
    const texts = readers(files).map((file) => ({
      file,
      text: readFileSync(join(ROOT, file), 'utf8'),
    }));
    assert.deepEqual(missingEntries(texts, workspace), []);
  });

  it('is listed in READS_THE_WHOLE_REPO only when it climbs to the root', () => {
    for (const file of READS_THE_WHOLE_REPO) {
      const text = readFileSync(join(ROOT, file), 'utf8');
      assert.equal(readsIn(file, text).climbsToRoot, true, file);
    }
  });

  it('says what a test file is', () => {
    assert.ok(TEST_FILE instanceof RegExp, `TEST_FILE is ${TEST_FILE}. Set it to a RegExp that matches the path of a test file.`);
  });

  it('says where its test runner runs', () => {
    assert.ok(['package', 'root'].includes(TESTS_RUN_FROM), `TESTS_RUN_FROM is ${TESTS_RUN_FROM}`);
  });

  it('names at least one project in each entry of PROJECTS', () => {
    for (const { folder, runs } of PROJECTS ?? []) {
      assert.ok(
        Array.isArray(runs) && runs.length > 0 && runs.every((run) => typeof run === 'string' && run),
        `the entry of ${folder} in PROJECTS needs runs: a list of the project names that a change there runs`,
      );
    }
  });

  it('names in tests only projects that the entry runs', () => {
    for (const { folder, runs, tests } of PROJECTS ?? []) {
      if (tests === undefined) continue;
      assert.ok(
        Array.isArray(tests) &&
          tests.length > 0 &&
          tests.every((test) => Array.isArray(runs) && runs.includes(test)),
        `the entry of ${folder} in PROJECTS has tests ${JSON.stringify(tests)}. Leave tests out, or make it ` +
          `a list of the projects of runs that run the tests in ${folder}.`,
      );
    }
  });

  it('has a folder in the checkout for each entry of PROJECTS', () => {
    for (const { folder } of PROJECTS ?? []) {
      assert.ok(files.some((file) => file.startsWith(`${folder}/`)), folder);
    }
  });

  it('is named in EXTRA_TESTS only by a package that exists', () => {
    const named = PROJECTS ? PROJECTS.flatMap(({ runs }) => runs) : workspace.map(({ name }) => name);
    const names = new Set([...named, SCRIPT_TESTS]);
    for (const { tests } of EXTRA_TESTS) {
      for (const test of tests) assert.ok(names.has(test), test);
    }
  });
});

/**
 * sieve's own layout: the Vitest projects of vitest.config.ts, and the folders
 * that NO_TESTS adds to the template's.
 */
describe('the layout of sieve in affected.mjs', () => {
  const config = readFileSync(join(ROOT, 'vitest.config.ts'), 'utf8');
  const names = [...config.matchAll(/\bname:\s*'([^']+)'/g)].map(([, name]) => name).sort();

  it('names each project of vitest.config.ts, and no other', () => {
    assert.deepEqual([...new Set(PROJECTS.flatMap(({ runs }) => runs))].sort(), names);
  });

  it('names a folder that vitest.config.ts includes tests from, and at least one project for it', () => {
    for (const { folder, runs } of PROJECTS) {
      assert.ok(config.includes(`'${folder}/`), `vitest.config.ts includes no test in ${folder}`);
      assert.ok(runs.length > 0, folder);
    }
  });

  it('names in tests only projects whose include holds tests of that folder', () => {
    // Each project's block of vitest.config.ts, from its name to the next name.
    const blocks = config.split(/\bname:\s*/).slice(1);
    for (const { folder, tests } of PROJECTS) {
      for (const name of tests ?? []) {
        const block = blocks.find((text) => text.startsWith(`'${name}'`)) ?? '';
        assert.ok(block.includes(`'${folder}/`), `the project ${name} includes no test in ${folder}`);
      }
    }
  });

  it('runs both projects for src/shared, which both load', () => {
    assert.deepEqual(scopeOf(['src/shared/api.ts']), {
      packages: 'none',
      extra: ['client', 'server'],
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
});
