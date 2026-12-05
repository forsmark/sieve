/**
 * Which tests `verify --affected` runs, from the files that a branch changes.
 * The full suite still runs once per batch, before a release. So a test that
 * this skips still runs before anything ships.
 *
 * Edit the layout below to match the repository. affected.test.mjs holds the
 * map in EXTRA_TESTS to what the tests read.
 */

/**
 * sieve is one pnpm package. Its unit tests run in the two Vitest projects of
 * vitest.config.ts, so each project counts as a package here: its folder, its
 * project name, and the projects whose code it imports. `src/shared` belongs
 * to neither, so a change there runs every test, as a root file does.
 * affected.test.mjs checks this list against vitest.config.ts.
 */
export const PROJECTS = [
  { folder: 'src/client', name: 'client', depends: [] },
  { folder: 'src/server', name: 'server', depends: [] },
];

/**
 * A path inside a workspace package. The match is the package's folder, such as
 * `src/server`. Write another pattern when packages sit elsewhere.
 */
export const PACKAGE = /^src\/(client|server)(?=\/)/;

/**
 * The Vitest projects that the filters of CONFIG.testFiltered in verify.mjs
 * select. A filter `...[<commit>]` selects the project of each changed file in
 * `files`, and each project that depends on it. Any other filter is a project
 * name.
 */
export function projectsOf(filters, files) {
  const names = new Set();
  for (const filter of filters) {
    if (!filter.startsWith('...[')) {
      names.add(filter);
      continue;
    }
    for (const file of files) {
      const folder = PACKAGE.exec(file)?.[0];
      const project = PROJECTS.find((one) => one.folder === folder);
      if (project) names.add(project.name);
    }
  }
  for (let grew = true; grew; ) {
    grew = false;
    for (const { name, depends } of PROJECTS) {
      if (!names.has(name) && depends.some((dep) => names.has(dep))) {
        names.add(name);
        grew = true;
      }
    }
  }
  return [...names].sort();
}

/**
 * The folder of scripts that is no workspace package. Its tests run with
 * `node --test`, because the workspace's test runner never sees them. Null when
 * the repository has no such folder.
 */
export const SCRIPTS_DIR = 'scripts';

/**
 * A change that matches one of these alone runs no tests, unless EXTRA_TESTS
 * names it. A string matches a path that starts with it. Leave out a folder
 * that a test reads, or give that read an entry in EXTRA_TESTS.
 */
export const NO_TESTS = [
  'docs/',
  // e2e tests choose their own tests. See references/playwright.md in the skill.
  'e2e/',
  '.claude/',
  '.agents/',
  '.impeccable/',
  // The specs and the plans. `spec-checks verify` checks openspec/ on its own.
  'openspec/',
  'plans/',
  'backlog/',
  // The vendored spec-checks CLI. `spec-checks verify` runs it.
  'tools/spec-checks/',
  // Markdown files at the root, such as README.md.
  /^[^/]+\.md$/,
];

/** The name EXTRA_TESTS uses for the tests of SCRIPTS_DIR. */
export const SCRIPT_TESTS = 'scripts';

/**
 * What runs when a path changes, beyond the package it sits in and the
 * dependents of that package. The test runner finds those by itself. Each entry
 * names a test that reads a file outside its own package, and why.
 * `affected.test.mjs` fails when a test reads across packages and no entry here
 * runs it. `tests` holds package names, or SCRIPT_TESTS. Here a package name
 * is a Vitest project name from PROJECTS.
 */
export const EXTRA_TESTS = [
  // `edge.test.ts` in server fetches /icon.png. With no client built, `iconFile` in
  // src/server/http/app.ts serves the client's source icon, read from the root.
  { path: /^src\/client\/public\/icon\.png$/, tests: ['server'] },
];

/**
 * A file that climbs to the repository root can read anything, and a scan of
 * its text cannot see what. So a person reads it, gives its reads an entry in
 * EXTRA_TESTS, and names it here, as a path from the root.
 */
export const READS_THE_WHOLE_REPO = [];

const matches = (file, rule) => (typeof rule === 'string' ? file.startsWith(rule) : rule.test(file));

/**
 * What a change to one file runs, as `{ rule, package, extra, scripts }`.
 * `rule` names the rule that matched: `scripts`, `package`, `no-tests` or
 * `root`. `package` is the package folder, for the rule `package` only.
 * `extra` names the packages that EXTRA_TESTS adds. `scripts` says whether the
 * tests of SCRIPTS_DIR run. verify prints this for each file, so an agent sees
 * what runs before it runs.
 */
export function ruleOf(file, extraTests = EXTRA_TESTS) {
  let scripts = false;
  const extra = new Set();
  for (const { path, tests } of extraTests) {
    if (!path.test(file)) continue;
    for (const test of tests) {
      // Without SCRIPTS_DIR there are no script tests to run.
      if (test === SCRIPT_TESTS) scripts = SCRIPTS_DIR !== null;
      else extra.add(test);
    }
  }
  const found = (rule, more = {}) => ({ rule, extra: [...extra].sort(), scripts, ...more });
  if (SCRIPTS_DIR && file.startsWith(`${SCRIPTS_DIR}/`)) {
    return found('scripts', { scripts: true });
  }
  const folder = PACKAGE.exec(file)?.[0];
  if (folder) return found('package', { package: folder });
  if (NO_TESTS.some((rule) => matches(file, rule))) return found('no-tests');
  // A root file, such as the lockfile or a shared config, can change any
  // package. A filter by changed packages can map it to none of them.
  return found('root', { scripts: SCRIPTS_DIR !== null });
}

/**
 * What a change to `files` runs, as `{ packages, extra, scripts }`.
 * `packages` is `all`, `changed` or `none`. `changed` means the changed
 * packages and their dependents, which the test runner's filter selects.
 * `extra` names more packages to test. `scripts` says whether the tests of
 * SCRIPTS_DIR run.
 */
export function scopeOf(files, extraTests = EXTRA_TESTS) {
  let packages = 'none';
  let scripts = false;
  const extra = new Set();
  for (const file of files) {
    const found = ruleOf(file, extraTests);
    for (const name of found.extra) extra.add(name);
    if (found.scripts) scripts = true;
    if (found.rule === 'root') packages = 'all';
    else if (found.rule === 'package' && packages === 'none') packages = 'changed';
  }
  return { packages, extra: packages === 'all' ? [] : [...extra].sort(), scripts };
}
