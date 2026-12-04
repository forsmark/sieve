import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { HELD, heldAbove, lockHolders, parentPid, projectName } from './heavy-lock.mjs';

const MODULE = join(dirname(fileURLToPath(import.meta.url)), 'heavy-lock.mjs');

describe('lockHolders', () => {
  const locks = [
    '1: FLOCK  ADVISORY  WRITE 4242 103:02:917504 0 EOF',
    '1: -> FLOCK  ADVISORY  WRITE 5151 103:02:917504 0 EOF',
    '2: POSIX  ADVISORY  WRITE 777 103:02:12 0 EOF',
    '',
  ].join('\n');

  it('names the process that holds the file, and not one that waits for it', () => {
    assert.deepEqual(lockHolders(locks, 917504), [4242]);
  });

  it('names nobody for a file that no one locks', () => {
    assert.deepEqual(lockHolders(locks, 1), []);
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
