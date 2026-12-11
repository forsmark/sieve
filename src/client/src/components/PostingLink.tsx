import type { ReactNode } from 'react';
import { postingLinkProps } from '../lib/postingLink';

/**
 * A link to the web page of a posting. In the home-screen web app a LinkedIn job opens in the LinkedIn
 * app; every other link opens the web page in a new tab. The hidden text after the label says which.
 */
export function PostingLink({ url, className, children }: { url: string; className?: string; children: ReactNode }) {
  const { hint, ...attrs } = postingLinkProps(url);
  return (
    <a {...attrs} className={className}>
      {children} <span className="sr-only">({hint})</span>
    </a>
  );
}
