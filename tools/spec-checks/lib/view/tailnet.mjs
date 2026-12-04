/**
 * `spec-checks view --tailnet`: show the viewer on the machine's tailnet with
 * `tailscale serve`. The viewer still listens on 127.0.0.1 only. Tailscale
 * answers HTTPS on the same port number, for devices of the tailnet only, and
 * passes each request on. Funnel, which opens a port to the internet, is never used.
 */
import { spawnSync } from 'node:child_process';

/** Runs the tailscale CLI. Tests pass their own. */
export function runTailscale(args) {
  const result = spawnSync('tailscale', args, { encoding: 'utf8', timeout: 15_000 });
  const out = result.stdout ?? '';
  // tailscale serve may print what to do, such as a link to turn on HTTPS, on stdout and wait.
  const said = [(result.stderr ?? '').trim(), out.trim()].filter(Boolean).join('\n');
  if (result.error) {
    if (result.error.code === 'ENOENT') return { ok: false, out: '', err: 'tailscale is not installed' };
    const reason = result.error.code === 'ETIMEDOUT' ? `tailscale ${args[0]} gave no answer in 15 seconds` : result.error.message;
    return { ok: false, out, err: said ? `${reason}. It said:\n${said}` : reason };
  }
  return { ok: result.status === 0, out, err: said };
}

const parse = (text) => {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
};

/** The machine's name on the tailnet, such as devbox.example.ts.net. Throws with the reason when there is none. */
export function tailnetName(run = runTailscale) {
  const status = run(['status', '--json']);
  if (!status.ok) throw new Error(status.err || 'tailscale status failed');
  const json = parse(status.out);
  if (json?.BackendState !== 'Running') throw new Error(`tailscale is not connected (state: ${json?.BackendState ?? 'unknown'})`);
  const name = json.Self?.DNSName?.replace(/\.$/, '');
  if (!name) throw new Error('tailscale gives this machine no DNS name. Turn on MagicDNS and HTTPS certificates for the tailnet.');
  return name;
}

/** Where `tailscale serve` sends HTTPS requests for a port today: a URL, or null when the port is free. */
export function servedTarget(name, port, run = runTailscale) {
  const status = run(['serve', 'status', '--json']);
  if (!status.ok) throw new Error(status.err || 'tailscale serve status failed');
  const json = parse(status.out) ?? {};
  if (!json.TCP?.[String(port)]) return null;
  const handlers = json.Web?.[`${name}:${port}`]?.Handlers ?? {};
  return handlers['/']?.Proxy ?? 'another handler';
}

/**
 * Add the `tailscale serve` entry for a viewer on 127.0.0.1:`port`. An entry
 * that already sends the port to the same address is kept: a viewer that was
 * killed before it could remove its entry leaves one. Resolves to the tailnet
 * URL and a function that removes the entry. Throws when the port serves
 * something else, or when tailscale refuses.
 */
export function startTailnet({ name, port, run = runTailscale }) {
  const local = `http://127.0.0.1:${port}`;
  const target = servedTarget(name, port, run);
  if (target !== null && target !== local) {
    throw new Error(`tailscale serve already uses port ${port} for ${target}. Name another port with --port.`);
  }
  if (target === null) {
    const added = run(['serve', '--bg', `--https=${port}`, local]);
    if (!added.ok) throw new Error(added.err || 'tailscale serve failed');
  }
  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    run(['serve', `--https=${port}`, 'off']);
  };
  return { url: `https://${name}:${port}/`, stop };
}
