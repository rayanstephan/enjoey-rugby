// Playing with friends goes through the online server of ComPete (rayanstephan/compete, server/README.md). It only lets in pages from
// SITE, so on the Claude play link the button opens the same game there. A room holds nothing but the match: no accounts, no chat.
export const SERVER = 'https://compete.cooked-jet-fighter.workers.dev', SITE = 'https://rayanstephan.github.io/enjoey-rugby/';
const here = typeof location === 'undefined' ? { hostname: '', search: '' } : location, own = ['localhost', '127.0.0.1'].includes(here.hostname) && new URLSearchParams(here.search).get('server');
export const server = () => (own || SERVER).replace(/\/$/, '');
export const canPlay = () => !!own || here.hostname === new URL(SITE).hostname;
