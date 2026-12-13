/**
 * Where a link to the web page of a posting goes.
 *
 * In the home-screen web app of an iPhone, iOS opens a link to another site in an in-app browser, and
 * that browser never hands the link to an app. So there a LinkedIn job gets the LinkedIn app link,
 * `linkedin://job/<id>`, which iOS hands to the LinkedIn app. Every other link opens the web page in a
 * new tab.
 */

/** Where a link to the web page of a posting goes. */
export interface PostingLinkProps {
  href: string;
  target?: '_blank';
  rel?: string;
  /** The hidden text after the link's label, such as "opens in a new tab". */
  hint: string;
}

/** The last part of the path of a LinkedIn job: the ID alone, or words and the ID, as in `engineer-at-acme-4488881572`. */
const JOB_PATH = /^\/jobs\/view\/(?:[^/]*-)?(\d+)\/?$/;

/**
 * The job ID of a LinkedIn job URL, such as `4488881572` from
 * `https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572`. Null for any other URL.
 */
export function linkedInJobId(url: string): string | null {
  let u: URL;
  try {
    u = new URL(url);
  } catch {
    return null;
  }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.hostname !== 'linkedin.com' && !u.hostname.endsWith('.linkedin.com')) return null;
  return JOB_PATH.exec(u.pathname)?.[1] ?? null;
}

/**
 * Sieve runs as the home-screen web app of an iPhone or iPad: iOS sets `navigator.standalone` there. A
 * Safari web app in the Dock of a Mac may set it too, and a Mac has no LinkedIn app, so the device must
 * also have a touch screen. An iPad reports a Mac in its user agent, but it has touch points.
 */
export function isHomeScreenApp(): boolean {
  return (navigator as Navigator & { standalone?: boolean }).standalone === true && navigator.maxTouchPoints > 0;
}

/** The LinkedIn app link of a posting URL in the home-screen web app, else null. */
function appLink(url: string): string | null {
  if (!isHomeScreenApp()) return null;
  const id = linkedInJobId(url);
  return id ? `linkedin://job/${id}` : null;
}

/**
 * The address, the target and the hidden text of a link to a posting's web page. The LinkedIn app link
 * has no target: in the same window iOS hands it to the app, and the page of sieve stays as it was.
 */
export function postingLinkProps(url: string): PostingLinkProps {
  const app = appLink(url);
  if (app) return { href: app, hint: 'opens in the LinkedIn app' };
  return { href: url, target: '_blank', rel: 'noopener noreferrer', hint: 'opens in a new tab' };
}

/** Opens a posting's web page as its link does, for the `o` key. */
export function openPostingPage(url: string): void {
  const app = appLink(url);
  if (app) window.open(app, '_self');
  else window.open(url, '_blank', 'noopener,noreferrer');
}
