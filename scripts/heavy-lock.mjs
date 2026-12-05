#!/usr/bin/env node
/**
 * One heavy job at a time on this machine. Parallel agents each start a test
 * run, and several full runs at once can use up the memory of the machine.
 *
 *   node scripts/heavy-lock.mjs <command> [arguments]   run any command under the lock
 *
 * scripts/verify.mjs takes the lock itself: it calls holdHeavyLock() before it
 * starts a command. Before that call it only reads git and checks its gate, so
 * a refused run does not wait. Give other heavy scripts, such as an e2e run or
 * a build, a call to holdHeavyLock() before their first heavy step.
 * A job waits up to two hours for the lock. HEAVY_LOCK_WAIT_SECONDS sets another
 * limit.
 *
 * A job that runs inside a job that holds the lock does not wait for it. So
 * nesting cannot deadlock: verify can start a heavy script, and a person can
 * still wrap a job in `flock` on this file by hand.
 *
 * The lock is a file under ~/.cache/<name>/, where <name> is the folder name
 * of the main checkout. Every worktree of the repository shares it.
 * HEAVY_LOCK_FILE sets another path, for example one that several projects share.
 *
 * It needs `flock` from util-linux, and reads /proc to find a holder above it.
 * Without `flock` it warns and runs the job with no lock.
 */
import { spawnSync } from 'node:child_process';
import {
  closeSync,
  constants,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));

/**
 * The folder name of the main checkout. A worktree gives the same name as the
 * main checkout, because git names the same common folder for both.
 */
export function projectName(cwd = HERE) {
  const result = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], {
    cwd,
    encoding: 'utf8',
  });
  if (result.status !== 0) return basename(cwd);
  const common = result.stdout.trim();
  return basename(common) === '.git' ? basename(dirname(common)) : basename(common, '.git');
}

/** The folder this project's lock and verify records live in. Not under TMPDIR: every session must share it. */
export const CACHE_DIR = `${homedir()}/.cache/${projectName()}`;

export const LOCK_FILE = process.env.HEAVY_LOCK_FILE ?? `${CACHE_DIR}/heavy.lock`;

/** Set on a job that runs under the lock, so the jobs it starts know. */
export const HELD = 'HEAVY_LOCK_HELD';

/** The wait for the lock. HEAVY_LOCK_WAIT_SECONDS sets it, and 0 means no wait. */
function waitSeconds(text = process.env.HEAVY_LOCK_WAIT_SECONDS) {
  const twoHours = 2 * 60 * 60;
  if (text === undefined || text === '') return twoHours;
  const seconds = Number(text);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds;
  console.error(`heavy-lock: HEAVY_LOCK_WAIT_SECONDS is not a number of seconds: ${text}. Waiting two hours.`);
  return twoHours;
}
/** flock's exit status when the wait runs out. The job's own status never reaches it. */
const TIMED_OUT = 75;

/**
 * The device number that stat gives for the device `major`:`minor`, as a
 * BigInt. This is the Linux and glibc encoding (makedev): the low 8 bits of the
 * minor, then 12 bits of the major, then the rest of the minor, then the rest
 * of the major.
 */
export function deviceNumber(major, minor) {
  const maj = BigInt(major);
  const min = BigInt(minor);
  return (min & 0xffn) | ((maj & 0xfffn) << 8n) | ((min & ~0xffn) << 12n) | ((maj & ~0xfffn) << 32n);
}

/**
 * The PIDs that hold a lock on the file with device number `dev` and inode
 * `ino`, read from the text of /proc/locks. Its `MAJ:MIN:INODE` field gives the
 * major and minor in hex, and the inode in decimal. An inode number names a
 * file only on one device, so both must match. Only a FLOCK line counts. A
 * POSIX or OFDLCK line is another kind of lock, and a line with `->` is a
 * process that still waits, not a holder.
 */
export function lockHolders(procLocks, dev, ino) {
  return procLocks
    .split('\n')
    .map((line) => line.trim().split(/\s+/))
    .filter((fields) => fields[1] === 'FLOCK' && fields.length >= 6)
    .filter((fields) => {
      const [major, minor, inode] = fields[5].split(':');
      if (!/^[0-9a-f]+$/i.test(major) || !/^[0-9a-f]+$/i.test(minor) || !/^\d+$/.test(inode)) return false;
      return (
        deviceNumber(`0x${major}`, `0x${minor}`) === BigInt(dev) && BigInt(inode) === BigInt(ino)
      );
    })
    .map((fields) => Number(fields[4]));
}

/** The parent PID in the text of /proc/<pid>/stat. The command name can hold spaces and parentheses. */
export function parentPid(stat) {
  return Number(stat.slice(stat.lastIndexOf(')') + 2).split(' ')[1]);
}

function ancestors(pid, sys) {
  const found = [];
  for (let at = pid; at > 1;) {
    try {
      at = parentPid(sys.readFileSync(`/proc/${at}/stat`, 'utf8'));
    } catch {
      break;
    }
    found.push(at);
  }
  return found;
}

/**
 * Whether the text of /proc/<pid>/fdinfo/<fd> shows a flock on inode `ino`.
 * The kernel writes a `lock:` line, in the format of /proc/locks, only for the
 * open file that holds the lock, not for another open file of the same inode.
 * The inode of that line is the open file's own, also where its device number
 * differs from stat's.
 */
export function fdinfoLocks(fdinfo, ino) {
  return fdinfo.split('\n').some((line) => {
    const fields = line.trim().split(/\s+/);
    if (fields[0] !== 'lock:' || fields[2] !== 'FLOCK' || fields.length < 7) return false;
    const inode = fields[6].split(':')[2];
    return /^\d+$/.test(inode ?? '') && BigInt(inode) === BigInt(ino);
  });
}

/**
 * Whether process `pid` holds a flock on the lock file through a file it has
 * open. `file` is the lock file's stat. The open file must hold a flock on the
 * same inode, and stat must give it the same device.
 *
 * The fdinfo comes first, because reading it does not touch the open file.
 * stat on /proc/<pid>/fd/<fd> follows the link into the file's own file
 * system, and a hung NFS, sshfs or FUSE mount blocks it. So stat runs only on
 * an open file that holds a flock on the lock file's inode.
 */
function holdsThroughOpenFile(pid, file, sys) {
  try {
    return sys.readdirSync(`/proc/${pid}/fd`).some((fd) => {
      try {
        if (!fdinfoLocks(sys.readFileSync(`/proc/${pid}/fdinfo/${fd}`, 'utf8'), file.ino)) return false;
        const open = sys.statSync(`/proc/${pid}/fd/${fd}`, { bigint: true });
        return open.dev === file.dev && open.ino === file.ino;
      } catch {
        return false;
      }
    });
  } catch {
    return false;
  }
}

/** The file system calls heldAbove makes. A test passes its own, to stand in for /proc. */
const SYSTEM = { readFileSync, readdirSync, statSync };

/**
 * Whether this process runs under a holder of the lock. A holder is an
 * ancestor that /proc/locks names, such as `flock` run by hand. underLock takes
 * the lock in a `flock` child that exits, so /proc/locks names a process that
 * is gone. There the holder is the ancestor whose open lock file holds the lock.
 *
 * A lock matches on device and inode, so a lock on a file of another device
 * with the same inode number is not this lock. The open files of the ancestors
 * are checked also when /proc/locks names no holder: on some file systems, such
 * as a btrfs subvolume, stat gives another device number than /proc/locks.
 * That check reads only fdinfo until an open file holds a flock on the lock
 * file's inode, so it does not stat the other open files of the ancestors.
 */
export function heldAbove(env = process.env, lockFile = LOCK_FILE, sys = SYSTEM) {
  if (env[HELD] === lockFile) return true;
  try {
    const file = sys.statSync(lockFile, { bigint: true });
    const holders = lockHolders(sys.readFileSync('/proc/locks', 'utf8'), file.dev, file.ino);
    return ancestors(process.pid, sys).some(
      (pid) => holders.includes(pid) || holdsThroughOpenFile(pid, file, sys),
    );
  } catch {
    return false;
  }
}

function say(message) {
  console.error(`heavy-lock: ${message}`);
}

const hasFlock = () => !spawnSync('flock', ['--version']).error;

/**
 * Run `command` with `args` under the lock, and return its exit status.
 *
 * This process opens the lock file, and flock takes the lock on that open file
 * and exits. The lock stays while this process keeps the file open, so the
 * job's exit status never mixes with flock's own. The job does not inherit the
 * file, and the lock ends when this process ends.
 */
export function underLock(command, args) {
  const env = { ...process.env, [HELD]: LOCK_FILE };
  const waitFor = waitSeconds();
  const runJob = () => spawnSync(command, args, { stdio: 'inherit', env }).status ?? 1;
  if (!hasFlock()) {
    say('flock was not found, so this job runs without the lock.');
    return runJob();
  }
  let fd;
  try {
    mkdirSync(dirname(LOCK_FILE), { recursive: true });
    // Read access is enough for flock, so a lock file of another user works.
    fd = openSync(LOCK_FILE, constants.O_RDONLY | constants.O_CREAT);
  } catch (error) {
    say(`could not open ${LOCK_FILE}: ${error.message}. Nothing ran.`);
    return 1;
  }
  try {
    const flock = (wait) =>
      spawnSync('flock', [...wait, '--conflict-exit-code', String(TIMED_OUT), '3'], {
        stdio: ['ignore', 'inherit', 'inherit', fd],
      });
    let taken = flock(['--nonblock']);
    if (taken.status === TIMED_OUT) {
      const hours = waitFor / 3600;
      const limit = Number.isInteger(hours) && hours > 0
        ? `${hours} ${hours === 1 ? 'hour' : 'hours'}`
        : `${waitFor} ${waitFor === 1 ? 'second' : 'seconds'}`;
      if (waitFor > 0) {
        say(`another heavy job holds ${LOCK_FILE}. Waiting for it, up to ${limit}.`);
      }
      taken = flock(['--wait', String(waitFor)]);
      if (taken.status === TIMED_OUT) {
        say(`gave up after ${limit}. Nothing ran.`);
        return TIMED_OUT;
      }
    }
    if (taken.error) throw taken.error;
    if (taken.status !== 0) {
      say(`flock could not take ${LOCK_FILE}. Nothing ran.`);
      return taken.status ?? 1;
    }
    return runJob();
  } finally {
    closeSync(fd);
  }
}

/**
 * Run this script again under the lock and exit with its status, unless a job
 * above it holds the lock. The second run starts from the top, so the work
 * before this call runs twice. Keep that work light, and call this before the
 * first heavy step.
 */
export function holdHeavyLock() {
  if (heldAbove()) return;
  process.exit(underLock(process.execPath, [...process.execArgv, ...process.argv.slice(1)]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [command, ...args] = process.argv.slice(2);
  if (!command) {
    say('expected a command: node scripts/heavy-lock.mjs <command> [arguments]');
    process.exit(1);
  }
  process.exit(
    heldAbove()
      ? (spawnSync(command, args, { stdio: 'inherit' }).status ?? 1)
      : underLock(command, args),
  );
}
