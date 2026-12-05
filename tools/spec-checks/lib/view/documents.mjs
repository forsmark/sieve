/**
 * What the viewer shows beside the main specs: each open OpenSpec change as one
 * page, and the project's other Markdown files. It reads files and runs only
 * `git ls-files`, so a page can rebuild it on every request.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, lstatSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { CHANGES, SPECS } from '../checks/common.mjs';

/** The files of a change that come first, in this order, with the name each part shows. */
const LEAD_FILES = [
  ['proposal.md', 'Proposal'],
  ['design.md', 'Design'],
  ['tasks.md', 'Tasks'],
];

/** At most this many documents show. A larger repo shows the first ones and says so. */
export const DOCUMENT_LIMIT = 500;

/** Folders the walk skips when the project is no git repo. In a repo, .gitignore decides. */
const SKIP = new Set(['node_modules', 'dist', 'build', 'coverage', 'vendor']);

/** A path in the project, with forward slashes. */
const posix = (path) => path.split(sep).join('/');

/** What is at `path` without following a link: 'file', 'folder', or null for a link, anything else or nothing. */
function kindAt(path) {
  try {
    const stat = lstatSync(path);
    if (stat.isFile()) return 'file';
    return stat.isDirectory() ? 'folder' : null;
  } catch {
    return null;
  }
}

/**
 * The text of the file at `path` in the project at `root`, or null. Only a
 * regular file whose real path stays inside the project is read, so a link,
 * also a link in a parent folder, never shows a file from elsewhere.
 */
export function readInside(root, path) {
  const full = join(root, path);
  if (kindAt(full) !== 'file') return null;
  try {
    const real = realpathSync(full);
    if (!real.startsWith(`${realpathSync(root)}${sep}`)) return null;
    return readFileSync(real, 'utf8');
  } catch {
    return null;
  }
}

/**
 * Whether the document list leaves a path out: the specs and the changes have
 * pages of their own, the vendored spec-checks CLI is no project text, and a
 * folder whose name starts with a dot holds tool files, such as .claude/.
 */
function leftOut(path) {
  if (path.startsWith(`${SPECS}/`) || path.startsWith(`${CHANGES}/`)) return true;
  if (path.startsWith('tools/spec-checks/')) return true;
  return path.split('/').some((part) => part.startsWith('.'));
}

/** The names in a folder, sorted, or none when it cannot be read. */
function namesIn(folder) {
  try {
    return readdirSync(folder).sort();
  } catch {
    return [];
  }
}

/**
 * Markdown files under `folder`, for a project that is no git repo. It skips
 * what the list leaves out as it goes, so those files do not count toward the
 * limit, and it stops one file past the limit.
 */
function walk(root, folder, found) {
  for (const name of namesIn(folder)) {
    if (found.length > DOCUMENT_LIMIT) return;
    if (name.startsWith('.') || SKIP.has(name)) continue;
    const path = join(folder, name);
    const relativePath = posix(relative(root, path));
    const kind = kindAt(path);
    if (kind === 'folder' && !leftOut(`${relativePath}/`)) walk(root, path, found);
    else if (kind === 'file' && name.endsWith('.md') && !leftOut(relativePath)) found.push(relativePath);
  }
}

/**
 * The project's Markdown files, as paths from the root, sorted. In a git repo
 * these are the tracked files and the new files that .gitignore does not hide.
 * `truncated` says that more files exist than DOCUMENT_LIMIT.
 */
export function listDocuments(root) {
  let paths;
  const git = spawnSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z', '--', '*.md'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (git.status === 0) {
    // A file deleted from the tree is still in the index until the next commit.
    // A link is left out: it can point outside the project.
    paths = [...new Set(git.stdout.split('\0').filter(Boolean))].filter((path) => kindAt(join(root, path)) === 'file');
  } else {
    paths = [];
    walk(root, root, paths);
  }
  const kept = paths.filter((path) => !leftOut(path)).sort();
  return { paths: kept.slice(0, DOCUMENT_LIMIT), truncated: kept.length > DOCUMENT_LIMIT };
}

/** A heading line `# Title`, with an optional closing run of `#` after a space. */
const TITLE = /^#\s+(.*?)(?:\s+#+)?\s*$/;

/** The index of a text's title line: its first line that is not blank or a comment, when that is a `# ` heading. Else -1. */
function titleLine(lines) {
  const at = lines.findIndex((line) => line.trim() !== '' && !line.trimStart().startsWith('<!--'));
  return at >= 0 && TITLE.test(lines[at]) ? at : -1;
}

const linesOf = (text) => text.replace(/\r\n?/g, '\n').split('\n');

/** The first `# ` heading of a Markdown text, before any other text, or null. */
export function titleOf(text) {
  const lines = linesOf(text);
  const at = titleLine(lines);
  return at >= 0 ? TITLE.exec(lines[at])[1] : null;
}

/** The lines of a Markdown text without the heading that titleOf returns, which the page shows as its own title. */
export function bodyLines(text) {
  const lines = linesOf(text);
  const at = titleLine(lines);
  if (at >= 0) lines.splice(at, 1);
  return lines;
}

/** The Markdown files of a change folder that are not lead files or delta specs, sorted. */
function otherFiles(folder, base = folder) {
  const found = [];
  for (const name of namesIn(folder)) {
    const path = join(folder, name);
    const kind = kindAt(path);
    if (kind === 'folder') {
      if (!(folder === base && name === 'specs')) found.push(...otherFiles(path, base));
    } else if (kind === 'file' && name.endsWith('.md') && !(folder === base && LEAD_FILES.some(([file]) => file === name))) {
      found.push(posix(relative(base, path)));
    }
  }
  return found;
}

/** The names of the open changes: each folder in openspec/changes but the archive. */
export function changeNames(root) {
  const folder = join(root, CHANGES);
  return namesIn(folder).filter((name) => name !== 'archive' && !name.startsWith('.') && kindAt(join(folder, name)) === 'folder');
}

/**
 * One open change as its parts, in reading order: the proposal, the design and
 * the tasks, then each delta spec, then any other Markdown file. Each part has a
 * label, its path from the root and its text. A link is left out. Null when no
 * such change exists.
 */
export function readChange(root, name) {
  if (!changeNames(root).includes(name)) return null;
  const folder = join(root, CHANGES, name);
  const parts = [];
  const add = (file, label) => {
    const path = posix(join(CHANGES, name, file));
    const text = readInside(root, path);
    if (text !== null) parts.push({ label, path, text });
  };
  for (const [file, label] of LEAD_FILES) add(file, label);
  const specs = join(folder, 'specs');
  if (kindAt(specs) === 'folder') {
    for (const capability of namesIn(specs)) {
      if (kindAt(join(specs, capability)) === 'folder') add(`specs/${capability}/spec.md`, `Spec delta: ${capability}`);
    }
  }
  for (const file of otherFiles(folder)) add(file, file);
  return { name, parts };
}

/** The first paragraph of a change's proposal under its Why heading, or its first paragraph, as one line. */
export function changeSummary(root, name) {
  const text = readInside(root, posix(join(CHANGES, name, 'proposal.md')));
  if (text === null) return '';
  const lines = text.replace(/\r\n?/g, '\n').split('\n');
  const why = lines.findIndex((line) => /^#{1,6}\s+why\b/i.test(line));
  const paragraph = [];
  for (const line of lines.slice(why >= 0 ? why + 1 : 0)) {
    if (/^#{1,6}\s/.test(line) || /^\s*([-*+]|\d+[.)])\s/.test(line)) {
      if (paragraph.length > 0) break;
      continue;
    }
    if (line.trim() === '') {
      if (paragraph.length > 0) break;
      continue;
    }
    paragraph.push(line.trim());
  }
  const summary = paragraph.join(' ');
  return summary.length > 240 ? `${summary.slice(0, 239)}…` : summary;
}

/**
 * The folder the viewer serves for `start`: the nearest folder at or above it
 * that holds openspec/, else the top of its git repo. Null when it has neither.
 */
export function findViewRoot(start) {
  let folder = resolve(start);
  for (;;) {
    if (existsSync(join(folder, 'openspec'))) return folder;
    const parent = dirname(folder);
    if (parent === folder) break;
    folder = parent;
  }
  const git = spawnSync('git', ['rev-parse', '--show-toplevel'], { cwd: resolve(start), encoding: 'utf8' });
  return git.status === 0 ? git.stdout.trim() : null;
}
