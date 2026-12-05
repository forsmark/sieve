import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { deviceNumber, HELD, heldAbove, lockHolders, parentPid, projectName } from './heavy-lock.mjs';

const MODULE = join(dirname(fileURLToPath(import.meta.url)), 'heavy-lock.mjs');

describe('deviceNumber', () => {
  it('encodes a small major and minor as stat does', () => {
    assert.equal(deviceNumber(0x103, 0x02), 66306n);
    assert.equal(deviceNumber(0, 0x2e), 46n);
  });

  it('puts the high bits of the minor above the major', () => {
    assert.equal(deviceNumber(8, 0x12345), 0x12300845n);
  });

  it('puts the high bits of the major above bit 32', () => {
    assert.equal(deviceNumber(0x1234, 0), 0x100000023400n);
  });
});

describe('lockHolders', () => {
  const disk = deviceNumber(0x103, 0x02);
  const locks = [
    '1: FLOCK  ADVISORY  WRITE 4242 103:02:917504 0 EOF',
    '1: -> FLOCK  ADVISORY  WRITE 5151 103:02:917504 0 EOF',
    '2: POSIX  ADVISORY  WRITE 777 103:02:12 0 EOF',
    '3: FLOCK  ADVISORY  WRITE 6262 00:2e:917504 0 EOF',
    '',
  ].join('\n');

  it('names the process that holds the file, and not one that waits for it', () => {
    assert.deepEqual(lockHolders(locks, disk, 917504n), [4242]);
  });

  it('names nobody for a file that no one locks', () => {
    assert.deepEqual(lockHolders(locks, disk, 1n), []);
  });

  it('matches the device too, so the same inode on another device is another file', () => {
    assert.deepEqual(lockHolders(locks, 46n, 917504n), [6262]);
    assert.deepEqual(lockHolders(locks, deviceNumber(8, 1), 917504n), []);
  });

  it('accepts a device and an inode given as numbers', () => {
    assert.deepEqual(lockHolders(locks, 66306, 917504), [4242]);
  });

  it('names the flock that holds a real file', { skip: spawnSync('flock', ['--version']).error && 'flock was not found' }, async () => {
    const dir = mkdtempSync(join(tmpdir(), 'heavy-lock-holders-'));
    const lock = join(dir, 'heavy.lock');
    writeFileSync(lock, '');
    const holder = spawn('flock', [lock, 'sleep', '30'], { stdio: 'ignore' });
    try {
      const { dev, ino } = statSync(lock, { bigint: true });
      const deadline = Date.now() + 5000;
      let holders = [];
      while (!holders.includes(holder.pid) && Date.now() < deadline) {
        await new Promise((done) => setTimeout(done, 20));
        holders = lockHolders(readFileSync('/proc/locks', 'utf8'), dev, ino);
      }
      assert.deepEqual(holders, [holder.pid]);
    } finally {
      holder.kill();
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('heldAbove on a stand-in /proc', () => {
  const lockFile = '/cache/heavy.lock';
  const disk = deviceNumber(0x103, 0x02);
  const other = deviceNumber(0x103, 0x05);
  const ino = 917504n;
  const parent = 4242;

  /**
   * This process runs under `parent`, which has the file `open` (device and
   * inode) open on fd 3 with a flock. /proc/locks holds `locks`.
   */
  function system({ locks, open }) {
    const files = {
      '/proc/locks': locks,
      [`/proc/${process.pid}/stat`]: `${process.pid} (node) S ${parent} 1 1 0 -1`,
      [`/proc/${parent}/stat`]: `${parent} (flock) S 1 1 1 0 -1`,
      [`/proc/${parent}/fdinfo/3`]: 'pos:\t0\nflags:\t0100000\nlock:\t1: FLOCK  ADVISORY  WRITE 4242 103:02:917504 0 EOF\n',
    };
    const stats = { [lockFile]: { dev: disk, ino }, [`/proc/${parent}/fd/3`]: open };
    const missing = (path) => Object.assign(new Error(`ENOENT: ${path}`), { code: 'ENOENT' });
    return {
      readFileSync(path) {
        if (!(path in files)) throw missing(path);
        return files[path];
      },
      readdirSync(path) {
        if (path === `/proc/${parent}/fd`) return ['3'];
        throw missing(path);
      },
      statSync(path, options) {
        assert.deepEqual(options, { bigint: true });
        if (!(path in stats)) throw missing(path);
        return stats[path];
      },
    };
  }

  it('is false when the parent locks a file on another device with the same inode', () => {
    const sys = system({
      locks: `1: FLOCK  ADVISORY  WRITE ${parent} 103:05:917504 0 EOF\n`,
      open: { dev: other, ino },
    });
    assert.equal(heldAbove({}, lockFile, sys), false);
  });

  it('is true when /proc/locks names the parent for this device and inode', () => {
    const sys = system({
      locks: `1: FLOCK  ADVISORY  WRITE ${parent} 103:02:917504 0 EOF\n`,
      open: { dev: other, ino },
    });
    assert.equal(heldAbove({}, lockFile, sys), true);
  });

  it('is true when the holder in /proc/locks is gone and the parent holds the lock through its open file', () => {
    const sys = system({
      locks: '1: FLOCK  ADVISORY  WRITE 99999 103:02:917504 0 EOF\n',
      open: { dev: disk, ino },
    });
    assert.equal(heldAbove({}, lockFile, sys), true);
  });

  it('is false when the gone holder locked the same inode on another device', () => {
    const sys = system({
      locks: '1: FLOCK  ADVISORY  WRITE 99999 103:05:917504 0 EOF\n',
      open: { dev: other, ino },
    });
    assert.equal(heldAbove({}, lockFile, sys), false);
  });

  it('is true through the open file where /proc/locks shows another device than stat, as on a btrfs subvolume', () => {
    const sys = system({
      locks: `1: FLOCK  ADVISORY  WRITE ${parent} 00:2f:917504 0 EOF\n`,
      open: { dev: disk, ino },
    });
    assert.equal(heldAbove({}, lockFile, sys), true);
  });
});

describe('parentPid', () => {
  it('reads past a command name that holds spaces and parentheses', () => {
    assert.equal(parentPid('31 (node (x) y) S 17 31 31 0 -1'), 17);
  });
});

describe('projectName', () => {
  const dir = mkdtempSync(join(tmpdir(), 'heavy-lock-name-'));
  after(() => rmSync(dir, { recursive: true, force: true }));
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_AUTHOR_NAME: 'Test',
    GIT_AUTHOR_EMAIL: 'test@example.com',
    GIT_COMMITTER_NAME: 'Test',
    GIT_COMMITTER_EMAIL: 'test@example.com',
  };
  const git = (cwd, ...args) => {
    const result = spawnSync('git', args, { cwd, env, encoding: 'utf8' });
    if (result.status !== 0) throw new Error(result.stderr);
  };

  it('is the folder name of the main checkout, also in a worktree', () => {
    const main = join(dir, 'project');
    mkdirSync(main);
    git(main, 'init', '-q', '-b', 'main');
    git(main, 'commit', '-q', '--allow-empty', '-m', 'Start');
    git(main, 'worktree', 'add', '-q', join(dir, 'project-wt'));
    assert.equal(projectName(main), 'project');
    assert.equal(projectName(join(dir, 'project-wt')), 'project');
  });

  it('is the folder name outside a repository', () => {
    const plain = join(dir, 'plain');
    mkdirSync(plain);
    assert.equal(projectName(plain), 'plain');
  });
});

describe('heldAbove', () => {
  const dir = mkdtempSync(join(tmpdir(), 'heavy-lock-'));
  const lock = join(dir, 'heavy.lock');
  writeFileSync(lock, '');
  after(() => rmSync(dir, { recursive: true, force: true }));

  const probe = `import { heldAbove } from ${JSON.stringify(MODULE)};
    process.stdout.write(String(heldAbove({}, ${JSON.stringify(lock)})));`;
  const node = ['node', '--input-type=module', '-e', probe];

  it('is true where a job that holds the lock set the variable', () => {
    assert.equal(heldAbove({ [HELD]: lock }, lock), true);
  });

  it('is true under a flock on the file by hand, so a nested job cannot deadlock', () => {
    const result = spawnSync('flock', ['--nonblock', lock, ...node], { encoding: 'utf8' });
    assert.equal(result.stdout, 'true', result.stderr);
  });

  it('is false where nobody above holds it', () => {
    const result = spawnSync(node[0], node.slice(1), { encoding: 'utf8' });
    assert.equal(result.stdout, 'false', result.stderr);
  });
});

describe('the heavy-lock command', { skip: spawnSync('flock', ['--version']).error && 'flock was not found' }, () => {
  const dir = mkdtempSync(join(tmpdir(), 'heavy-lock-cli-'));
  const lock = join(dir, 'heavy.lock');
  after(() => rmSync(dir, { recursive: true, force: true }));
  // No HELD from a verify that runs these tests, so the command takes its own lock.
  const env = { ...process.env, [HELD]: '', HEAVY_LOCK_FILE: lock };
  const heavyLock = (args, extra = {}) =>
    spawnSync('node', [MODULE, ...args], { env: { ...env, ...extra }, encoding: 'utf8' });

  it("returns the job's own status, also 75, and reports no timeout", () => {
    const result = heavyLock(['sh', '-c', 'exit 75']);
    assert.equal(result.status, 75, result.stderr);
    assert.doesNotMatch(result.stderr, /gave up/);
  });

  it('holds the lock while the job runs', () => {
    const result = heavyLock(['sh', '-c', `flock --nonblock ${lock} true; echo $?`]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), '1');
  });

  it('keeps the lock file out of the job, so the lock ends with this process', () => {
    const result = heavyLock(['sh', '-c', `ls -l /proc/$$/fd | grep -c ${lock}; true`]);
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.stdout.trim(), '0');
  });

  it('sees its own holder above a job that lost the variable', () => {
    const probe = `import { heldAbove } from ${JSON.stringify(MODULE)};
      process.stdout.write(String(heldAbove({}, ${JSON.stringify(lock)})));`;
    const result = heavyLock(['node', '--input-type=module', '-e', probe]);
    assert.equal(result.stdout, 'true', result.stderr);
  });

  it('runs on a lock file it may only read', () => {
    const readOnly = join(dir, 'read-only.lock');
    writeFileSync(readOnly, '');
    chmodSync(readOnly, 0o444);
    const result = heavyLock(['true'], { HEAVY_LOCK_FILE: readOnly });
    assert.equal(result.status, 0, result.stderr);
  });

  /** Another job that holds the lock, in a process group of its own, so the test can stop all of it. */
  async function holdLock() {
    const holder = spawn('flock', [lock, 'sleep', '30'], { stdio: 'ignore', detached: true });
    const deadline = Date.now() + 5000;
    while (spawnSync('flock', ['--nonblock', lock, 'true']).status === 0) {
      if (Date.now() > deadline) {
        release(holder);
        throw new Error('the holder did not take the lock within 5 s');
      }
      await new Promise((done) => setTimeout(done, 20));
    }
    return () => release(holder);
  }

  /** Stops the holder's group. A holder that already ended is no error, so a failed assertion shows. */
  function release(holder) {
    try {
      process.kill(-holder.pid);
    } catch {
      // It ended already.
    }
  }

  it('sees no holder above a process that only has the lock file open', async () => {
    const stop = await holdLock();
    try {
      const probe = `import { heldAbove } from ${JSON.stringify(MODULE)};
        process.stdout.write(String(heldAbove({}, ${JSON.stringify(lock)})));`;
      // The shell stays as the parent, with the lock file open and no lock.
      const script = `exec 3<${lock}; node --input-type=module -e "$0"; :`;
      const result = spawnSync('sh', ['-c', script, probe], { encoding: 'utf8' });
      assert.equal(result.stdout, 'false', result.stderr);
    } finally {
      stop();
    }
  });

  for (const [wait, words] of [
    ['1', '1 second'],
    ['0', '0 seconds'],
  ]) {
    it(`gives up after a wait of ${words} when another job holds the lock, and runs nothing`, async () => {
      const release = await holdLock();
      try {
        const marker = join(dir, 'ran');
        const result = heavyLock(['sh', '-c', `touch ${marker}`], { HEAVY_LOCK_WAIT_SECONDS: wait });
        assert.equal(result.status, 75, result.stderr);
        assert.ok(result.stderr.includes(`gave up after ${words}. Nothing ran.`), result.stderr);
        assert.equal(existsSync(marker), false);
      } finally {
        release();
      }
    });
  }
});
