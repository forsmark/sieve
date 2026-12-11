import { afterEach, describe, expect, it, vi } from 'vitest';
import { isHomeScreenApp, linkedInJobId, openPostingPage, postingLinkProps } from './postingLink';
import { mockHomeScreenApp, mockMacWebApp } from '../test/homeScreen';

const NORDEA = 'https://dk.linkedin.com/jobs/view/software-engineer-at-nordea-4488881572';
const JOBINDEX = 'https://www.jobindex.dk/jobannonce/h1234567/frontend-developer';

describe('linkedInJobId', () => {
  it('reads the job ID at the end of the path of a LinkedIn job', () => {
    expect(linkedInJobId(NORDEA)).toBe('4488881572');
    expect(linkedInJobId('https://www.linkedin.com/jobs/view/4488881572/')).toBe('4488881572');
    expect(linkedInJobId('https://linkedin.com/jobs/view/4488881572')).toBe('4488881572');
  });

  it('finds no job ID in a URL that is no LinkedIn job', () => {
    expect(linkedInJobId(JOBINDEX)).toBeNull();
    expect(linkedInJobId('https://evil-linkedin.com/jobs/view/1')).toBeNull();
    expect(linkedInJobId('https://linkedin.com.evil.example/jobs/view/1')).toBeNull();
    expect(linkedInJobId('https://www.linkedin.com/in/someone-123')).toBeNull();
    expect(linkedInJobId('https://www.linkedin.com/jobs/view/engineer-at-acme')).toBeNull();
    expect(linkedInJobId('ftp://www.linkedin.com/jobs/view/123')).toBeNull();
    expect(linkedInJobId('javascript://www.linkedin.com/jobs/view/123')).toBeNull();
    expect(linkedInJobId('not a url')).toBeNull();
  });
});

describe('postingLinkProps', () => {
  it('gives the LinkedIn app link with no target in the home-screen web app', () => {
    mockHomeScreenApp();
    expect(isHomeScreenApp()).toBe(true);
    expect(postingLinkProps(NORDEA)).toEqual({ href: 'linkedin://job/4488881572', hint: 'opens in the LinkedIn app' });
  });

  it('gives the web page in a new tab in a browser tab', () => {
    expect(isHomeScreenApp()).toBe(false);
    expect(postingLinkProps(NORDEA)).toEqual({ href: NORDEA, target: '_blank', rel: 'noopener noreferrer', hint: 'opens in a new tab' });
  });

  it('gives the web page in a new tab in a Safari web app in the Dock of a Mac', () => {
    mockMacWebApp();
    expect(isHomeScreenApp()).toBe(false);
    expect(postingLinkProps(NORDEA)).toEqual({ href: NORDEA, target: '_blank', rel: 'noopener noreferrer', hint: 'opens in a new tab' });
  });

  it('gives the web page in a new tab for a posting of another source in the home-screen web app', () => {
    mockHomeScreenApp();
    expect(postingLinkProps(JOBINDEX)).toEqual({ href: JOBINDEX, target: '_blank', rel: 'noopener noreferrer', hint: 'opens in a new tab' });
  });
});

describe('openPostingPage', () => {
  afterEach(() => vi.restoreAllMocks());

  it('opens the web page in a new window in a browser tab', () => {
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    openPostingPage(NORDEA);
    expect(open).toHaveBeenCalledWith(NORDEA, '_blank', 'noopener,noreferrer');
  });

  it('opens the LinkedIn app link in the same window in the home-screen web app', () => {
    mockHomeScreenApp();
    const open = vi.spyOn(window, 'open').mockReturnValue(null);
    openPostingPage(NORDEA);
    expect(open).toHaveBeenCalledWith('linkedin://job/4488881572', '_self');
  });
});
