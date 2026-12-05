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
  TESTS_RUN_FROM,
} from './affected.mjs';

// `join(__dirname, '..', '..')` says the same as `'../..'`.
const joinArguments = (text) => {
  const apart = /['"`]((?:\.\.\/)*\.\.)['"`]\s*,\s*['"`](\.\.(?:\/[^'"`]*)?)['"`]/;
  let joined = text;
  while (apart.test(joined)) joined = joined.replace(apart, "'$1/$2'");
  return joined;
};

// The calls that take a path from the working directory, sync or async, also
// as `fs.promises.readFile` or `fsp.stat`. `require.resolve` and
// `import.meta.resolve` find a module from the file, so they are no such call.
const CALL =
  '(?<![\\w$]|require\\.|meta\\.)(resolve|read\\w*Sync|readFile|readdir|readlink|existsSync|l?stat(?:Sync)?|access(?:Sync)?|open(?:Sync)?|opendir(?:Sync)?|createReadStream)\\(\\s*';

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
 * TESTS_RUN_FROM says of the packages' runner.
 */
function workingFolder(home, testsRunFrom) {
  if (testsRunFrom !== 'package' && testsRunFrom !== 'root') {
    throw new Error(`TESTS_RUN_FROM is '${testsRunFrom}'. Set it to 'package' or 'root'.`);
  }
  return testsRunFrom === 'package' && home !== SCRIPTS_DIR ? home : '';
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
 * Whether a change to `path` runs the tests that run `file`. With PROJECTS set,
 * those are each project that a change to the file runs: every project, for a
 * file in no project folder. Otherwise they are the tests of its package, named
 * by `name` from its package.json.
 */
function runsWhenChanged(path, file, name, manifests, extraTests, projects) {
  const scope = scopeOf([asChange(path)], extraTests, projects);
  if (isTestOfScripts(file)) return scope.scripts;
  if (scope.packages === 'all') return true;
  if (projects) {
    const home = homeOf(file, projects);
    const runs = home === '' ? allProjects(projects) : runsOf(home, projects);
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
 */
export function missingEntries(
  files,
  manifests,
  extraTests = EXTRA_TESTS,
  testsRunFrom = TESTS_RUN_FROM,
  projects = PROJECTS,
) {
  return files.flatMap(({ file, text }) => {
    const { reads, climbsToRoot } = readsIn(file, text, testsRunFrom, projects);
    const home = homeOf(file, projects);
    const name = manifests?.find((manifest) => manifest.folder === home)?.name;
    const unrun = reads.filter(
      (path) => !runsWhenChanged(path, file, name, manifests, extraTests, projects),
    );
    // Without a package.json, the reader's package has no name that a filter selects.
    const nameless = !projects && !isTestOfScripts(file) && name === undefined;
    const scanned =
      nameless && unrun.length > 0
        ? [
            `${file} reads ${unrun.join(', ')}, and ${home} has no package.json, so no filter ` +
              'selects its tests. Give it one, or name the test projects in PROJECTS.',
          ]
        : unrun.map((path) => `${file} reads ${path}, and no entry in EXTRA_TESTS runs it`);
    // A script test finds its own scripts from the root, so only its literal paths count.
    return climbsToRoot && !isTestOfScripts(file) && !READS_THE_WHOLE_REPO.includes(file)
      ? [...scanned, `${file} climbs to the repository root, and READS_THE_WHOLE_REPO lacks it`]
      : scanned;
  });
}
