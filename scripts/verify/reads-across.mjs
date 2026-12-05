/**
 * Finds what the code of a package, and the tests of the scripts, read outside
 * their own folder. `affected.test.mjs` uses it to hold the map in
 * `affected.mjs` to those reads.
 *
 * It reads paths off the text, so a path that code builds from variables stays
 * unseen. That is why a file that climbs to the repository root must be listed
 * by hand, in READS_THE_WHOLE_REPO.
 */
import { dirname, join, normalize } from 'node:path';
import {
  EXTRA_TESTS,
  packageOf,
  PROJECTS,
  READS_THE_WHOLE_REPO,
  runsOf,
  SCRIPTS_DIR,
  scopeOf,
  TEST_FILE,
  TESTS_RUN_FROM,
} from './affected.mjs';

// `join(__dirname, '..', '..')` says the same as `'../..'`.
const joinArguments = (text) => {
  const apart = /['"`]((?:\.\.\/)*\.\.)['"`]\s*,\s*['"`](\.\.(?:\/[^'"`]*)?)['"`]/;
  let joined = text;
  while (apart.test(joined)) joined = joined.replace(apart, "'$1/$2'");
  return joined;
};

// The calls that take a path from the working directory, sync or async. A call
// counts when it is bare, such as `readFile(`, or made on fs or path under any
// name: `fs.`, `fsp.`, `path.`, `promises.`, a name that starts with fs, such
// as `fsPromises.` or `fse.`, or ends with it, such as `nodeFs.` or `this.fs.`.
// A `default.`, `promises.`, `posix.` or `win32.` may follow that name, and the
// dot may be `?.` or stand on its own line. A call on the result of a call,
// such as `require('fs').readFileSync(`, counts too. A call on any other
// object, such as `window.open(` or `router.open(`, reads no file.
// `require.resolve` and `import.meta.resolve` find a module from the file, so
// they are no such call either. A bare `open(` stays a read: `fs/promises`
// exports `open`.
const DOT = '\\s*\\??\\.\\s*';
const FS_OR_PATH = '(?:\\)|(?<![\\w$])(?:path|promises|(?:fs|Fs)[\\w$]*|[\\w$]*(?:fs|Fs|FS)))';
const CALL =
  `(?:(?<![\\w$])(?<!\\.\\s*)|(?<=${FS_OR_PATH}${DOT}(?:(?:default|promises|posix|win32)${DOT})*))` +
  '(resolve|read\\w*Sync|readFile|readdir|readlink|existsSync|l?stat(?:Sync)?|access(?:Sync)?|open(?:Sync)?|opendir(?:Sync)?|createReadStream)\\(\\s*';

// A climb is a path with a `..` in it, such as `'../a'` or `'./src/../../web'`.
// It opens a string, or follows `${__dirname}/`. In a bare call it starts from
// the working directory: for a package, its folder or the repository root, as
// TESTS_RUN_FROM says; for a script test, the root. Any other climb starts from
// the file's own folder.
const CLIMB = new RegExp(
  `(?:${CALL})?(?:['"\`]|\\}\\/)((?:[\\w.@+-]+\\/)*\\.\\.(?:\\/[^'"\`\\s$]*)?)`,
  'g',
);

// A bare call with a path that does not climb, such as `resolve('src/a.png')`.
// It reads from the working directory too.
const BARE_READ = new RegExp(
  `${CALL}['"\`](?![/'"\`]|[\\w+.-]+:)(?![^'"\`]*\\.\\.)([^'"\`\\s$]+)['"\`]`,
  'g',
);

/**
 * Whether a bare call reads `path`. A promise's `resolve('e2e')` looks like
 * `path.resolve('e2e')`, so `resolve` counts only a path with a `/` in it or a
 * file extension.
 */
const isRead = (call, path) =>
  call !== 'resolve' ||
  (path !== '.' && path !== './' && (path.includes('/') || /\.[a-z]\w*$/i.test(path)));

// A path joined to a constant for the root. Add the names the project uses.
const FROM_THE_ROOT = /(?:join|resolve)\(\s*(?:ROOT|REPO|REPO_ROOT|repoRoot\(\))\s*,\s*['"`]([^'"`$]+)/g;

const isTestOfScripts = (file) => SCRIPTS_DIR !== null && file.startsWith(`${SCRIPTS_DIR}/`);

/** The folder of the package or the project that holds `path`, or undefined. */
const folderOf = (path, projects) => packageOf(`${path}/`, projects);

/**
 * The folder that a file's own reads stay inside, by its path from the
 * repository. With PROJECTS set, a file in no project folder, such as a setup
 * file that every project loads, has the root '' for its home.
 */
const homeOf = (file, projects) =>
  isTestOfScripts(file) ? SCRIPTS_DIR : (folderOf(file, projects) ?? (projects ? '' : undefined));

const inside = (path, folder) => path === folder || path.startsWith(`${folder}/`);

/**
 * Whether a read of `path` leaves `home`. With PROJECTS set, a path in a
 * deeper project folder inside the home, such as src/client/legacy inside
 * src/client, leaves it too, because a change there runs other projects.
 */
const isOutside = (path, home, projects) => {
  // git ignores `.env`, so no change ever names it.
  if (path.startsWith('..') || /(^|\/)\.env$/.test(path)) return false;
  if (!inside(path, home)) return true;
  const owner = projects ? folderOf(path, projects) : undefined;
  return owner !== undefined && owner !== home;
};

/**
 * The folder a bare call starts from, by its path from the repository. The root
 * is ''. `node --test` runs the script tests from the root, whatever
 * TESTS_RUN_FROM says of the packages' runner. A file outside every package
 * has no home, so its bare calls start at the root too.
 */
function workingFolder(home, testsRunFrom) {
  if (testsRunFrom !== 'package' && testsRunFrom !== 'root') {
    throw new Error(`TESTS_RUN_FROM is '${testsRunFrom}'. Set it to 'package' or 'root'.`);
  }
  return testsRunFrom === 'package' && home !== SCRIPTS_DIR ? (home ?? '') : '';
}

/**
 * What one file reaches outside its home: paths, and whether it climbs to the
 * root. `testsRunFrom` is where its test run starts, as TESTS_RUN_FROM says.
 * `projects` is PROJECTS, which finds the home when it is set.
 */
export function readsIn(file, text, testsRunFrom = TESTS_RUN_FROM, projects = PROJECTS) {
  const home = homeOf(file, projects);
  const working = workingFolder(home, testsRunFrom);
  const reads = new Set();
  let climbsToRoot = false;
  const joined = joinArguments(text);
  const add = (start, path) => {
    const target = normalize(join(start, path))
      .replace(/\?.*$/, '')
      .replace(/\/$/, '');
    if (target === '.') climbsToRoot = true;
    else if (isOutside(target, home, projects)) reads.add(target);
  };

  for (const [, bareCall, climb] of joined.matchAll(CLIMB)) {
    add(bareCall ? working : dirname(file), climb);
  }
  // From a package's folder, such a path stays inside the package.
  for (const [, call, path] of joined.matchAll(BARE_READ)) {
    if (isRead(call, path)) add(working, path);
  }
  for (const [, path] of joined.matchAll(FROM_THE_ROOT)) {
    const target = path.replace(/^(\.\.\/)+/, '').replace(/\/$/, '');
    if (isOutside(target, home, projects)) reads.add(target);
  }
  return { reads: [...reads], climbsToRoot };
}

/** The name of the package that holds `path`, and every package that depends on it, however far along. */
function reachedBy(path, manifests) {
  const own = manifests.find((manifest) => manifest.folder === folderOf(path, null));
  if (!own) return new Set();
  const reached = new Set([own.name]);
  for (let grew = true; grew;) {
    grew = false;
    for (const { name, depends } of manifests) {
      if (!reached.has(name) && depends.some((dep) => reached.has(dep))) {
        reached.add(name);
        grew = true;
      }
    }
  }
  return reached;
}

/** A read path as `scopeOf` sees a change. A folder has no name of its own. */
const asChange = (path) => (/\.\w+$/.test(path) ? path : `${path}/`);

/** Every project name in PROJECTS. */
const allProjects = (projects) => [...new Set(projects.flatMap(({ runs }) => runs ?? []))];

/**
 * The project names that run the tests in `folder`, a folder of PROJECTS: for
 * each entry of the folder, its `tests`, or its `runs` when its `tests` is
 * missing, empty or no list. So the guard never passes a read for want of a
 * project to ask for.
 */
const testsOf = (folder, projects) => {
  const entries = projects.filter((project) => project.folder === folder);
  const named = entries.flatMap((entry) =>
    Array.isArray(entry.tests) && entry.tests.length > 0 ? entry.tests : runsOf(folder, [entry]),
  );
  return [...new Set(named)].sort();
};

/**
 * Whether a change to `path` runs the tests that run `file`. With PROJECTS set,
 * those are, for a test file as `testFile` says, the projects that run the
 * tests in its folder: the `tests` of its entry, which default to its `runs`.
 * For any other file in a project folder, they are the projects of `runs`,
 * which each load its code. For a file in no project folder, they are every
 * project. Without PROJECTS, they are the tests of its package, named by
 * `name` from its package.json.
 */
function runsWhenChanged(path, file, name, manifests, extraTests, projects, testFile) {
  const scope = scopeOf([asChange(path)], extraTests, projects);
  if (isTestOfScripts(file)) return scope.scripts;
  if (scope.packages === 'all') return true;
  if (projects) {
    const home = homeOf(file, projects);
    const runs =
      home === '' ? allProjects(projects) : testFile.test(file) ? testsOf(home, projects) : runsOf(home, projects);
    return runs.every((run) => scope.extra.includes(run));
  }
  if (scope.extra.includes(name)) return true;
  return scope.packages === 'changed' && reachedBy(path, manifests).has(name);
}

/**
 * What the map in `affected.mjs` lacks, one line each. `files` holds the path
 * and the text of each file. `manifests` holds the folder, the name and the
 * workspace dependencies of each package, as the test runner's filter follows
 * them. With `projects`, PROJECTS, set, the guard needs no manifests.
 * `testFile`, TEST_FILE, tells a test file from other code.
 */
export function missingEntries(
  files,
  manifests,
  extraTests = EXTRA_TESTS,
  testsRunFrom = TESTS_RUN_FROM,
  projects = PROJECTS,
  testFile = TEST_FILE,
) {
  return files.flatMap(({ file, text }) => {
    const { reads, climbsToRoot } = readsIn(file, text, testsRunFrom, projects);
    const home = homeOf(file, projects);
    const name = manifests?.find((manifest) => manifest.folder === home)?.name;
    const unrun = reads.filter(
      (path) => !runsWhenChanged(path, file, name, manifests, extraTests, projects, testFile),
    );
    // Without a package.json, the reader's package has no name that a filter selects.
    // A file in no package has no package to select at all.
    const nameless = !projects && !isTestOfScripts(file) && name === undefined;
    const why =
      home === undefined
        ? `${file} is in no package, so no filter selects it. Move it into a package`
        : `${home} has no package.json, so no filter selects its tests. Give it one`;
    const scanned =
      nameless && unrun.length > 0
        ? [`${file} reads ${unrun.join(', ')}, and ${why}, or name the test projects in PROJECTS.`]
        : unrun.map((path) => `${file} reads ${path}, and no entry in EXTRA_TESTS runs it`);
    // A script test finds its own scripts from the root, so only its literal paths count.
    return climbsToRoot && !isTestOfScripts(file) && !READS_THE_WHOLE_REPO.includes(file)
      ? [...scanned, `${file} climbs to the repository root, and READS_THE_WHOLE_REPO lacks it`]
      : scanned;
  });
}
