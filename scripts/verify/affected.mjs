/**
 * Which tests `verify --affected` runs, from the files that a branch changes.
 * The full suite still runs once per batch, before a release. So a test that
 * this skips still runs before anything ships.
 *
 * Edit the layout below to match the repository. affected.test.mjs holds the
 * map in EXTRA_TESTS to what the tests read. Keep the rest, and keep the next
 * line: the fstack audit reads it to tell this copy from an older one. The
 * line is a hash of the template's code, without its comments. When you merge
 * in a newer template, take its line too.
 * fstack template a62fe1064f4e
 */

/**
 * A path inside a workspace package. The match is the package's folder, such as
 * `packages/core`. Write another pattern when packages sit elsewhere.
 */
export const PACKAGE = /^(apps|packages)\/[^/]+(?=\/)/;

/**
 * The folder of scripts that is no workspace package. Its tests run with
 * `node --test`, because the workspace's test runner never sees them. Null when
 * the repository has no such folder.
 */
export const SCRIPTS_DIR = 'scripts';

/**
 * Where the test runner runs, and so where a bare call such as
 * `resolve('src/a.png')` starts. 'package' when each package's tests run in the
 * package's folder, as `turbo run test` runs them. 'root' when one runner runs
 * from the repository root, as Vitest does with `projects` in a root config.
 */
export const TESTS_RUN_FROM = 'root';

/**
 * The test projects of a repository whose projects have no package.json of
 * their own, such as the Vitest projects of one package under src/client and
 * src/server. Each entry names a folder, and the projects that a change in it
 * runs, by the names that the test runner selects them by: the project whose
 * tests sit there, and each project whose tests load its code. The deepest
 * folder that holds a file decides. With PROJECTS set, it takes the place of
 * PACKAGE, and verify passes the project names to CONFIG.testFiltered.
 *
 * An entry may also name in `tests` the projects that run the tests in its
 * folder, when they are fewer than `runs`. Each must be in `runs`. Without
 * `tests`, they are the projects of `runs`. The guard in affected.test.mjs
 * holds each test file in the folder, as TEST_FILE says, to those projects: a
 * change to what the test reads must run them. It holds each other file there
 * to the projects of `runs`, because each of them loads that code.
 *
 * Null in a workspace with a package.json in each package, as under turbo:
 * PACKAGE finds the packages, and the runner's filter follows their dependencies.
 *
 * sieve is one pnpm package. Its unit tests run in the two Vitest projects of
 * vitest.config.ts. affected.test.mjs checks this list against that file.
 */
export const PROJECTS = [
  { folder: 'src/client', runs: ['client'] },
  { folder: 'src/server', runs: ['server'] },
  // Both projects load the shared code, and the server project holds its tests.
  { folder: 'src/shared', runs: ['client', 'server'], tests: ['server'] },
];

/**
 * What a test file is, by its path. The guard holds a test file in a folder of
 * PROJECTS to the `tests` of its entry, and any other file there to its `runs`.
 * The default matches Vitest's default names, `*.{test,spec}.?(c|m)[jt]s?(x)`.
 * Write the names of the project's runner when they differ.
 */
export const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/;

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
 * runs it. `tests` holds package names, or SCRIPT_TESTS. Here they are the
 * Vitest project names of PROJECTS.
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

/**
 * The folder of the package or the project that holds `file`, or undefined.
 * With `projects` set, the deepest folder of PROJECTS that holds the file.
 * Otherwise the folder that PACKAGE finds.
 */
export function packageOf(file, projects = PROJECTS) {
  if (!projects) return PACKAGE.exec(file)?.[0];
  const holders = projects
    .map(({ folder }) => folder)
    .filter((folder) => file.startsWith(`${folder}/`));
  return holders.sort((a, b) => b.length - a.length)[0];
}

/** The project names that a change in `folder`, a folder of PROJECTS, runs. */
export function runsOf(folder, projects = PROJECTS) {
  const entries = projects.filter((project) => project.folder === folder);
  return [...new Set(entries.flatMap(({ runs }) => runs ?? []))].sort();
}

const matches = (file, rule) => (typeof rule === 'string' ? file.startsWith(rule) : rule.test(file));

/**
 * What a change to one file runs, as `{ rule, package, extra, scripts }`.
 * `rule` names the rule that matched: `scripts`, `package`, `project`,
 * `no-tests` or `root`. `package` is the package folder, for the rule
 * `package` only. The rule `project` matches with PROJECTS set, in place of
 * `package`: it has `folder`, the folder of PROJECTS, and `projects`, the names
 * that its entry runs. `extra` names the packages or projects that EXTRA_TESTS
 * adds. `scripts` says whether the tests of SCRIPTS_DIR run. verify prints this
 * for each file, so an agent sees what runs before it runs.
 */
export function ruleOf(file, extraTests = EXTRA_TESTS, projects = PROJECTS) {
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
  const folder = packageOf(file, projects);
  if (folder && projects) {
    return found('project', { folder, projects: runsOf(folder, projects) });
  }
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
 * SCRIPTS_DIR run. With PROJECTS set, `packages` is `all` or `none`, and
 * `extra` names each project to test.
 */
export function scopeOf(files, extraTests = EXTRA_TESTS, projects = PROJECTS) {
  let packages = 'none';
  let scripts = false;
  const extra = new Set();
  for (const file of files) {
    const found = ruleOf(file, extraTests, projects);
    for (const name of [...found.extra, ...(found.projects ?? [])]) extra.add(name);
    if (found.scripts) scripts = true;
    if (found.rule === 'root') packages = 'all';
    else if (found.rule === 'package' && packages === 'none') packages = 'changed';
  }
  return { packages, extra: packages === 'all' ? [] : [...extra].sort(), scripts };
}
