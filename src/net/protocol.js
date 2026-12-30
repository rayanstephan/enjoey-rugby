// What the game and the online server (ComPete's server/worker.js) agree on. VERSION belongs to the server; GAME is ours: raise it when an
// older copy of EnJoey could no longer play with a newer one.
export const VERSION = 2, GAME = 'enjoey11';
export const MAX_PEOPLE = 4;
export const CODE_CHARS = 'CDFHJKMNPRTVWXY34679', CODE_LENGTH = 6; // nothing that looks like something else
export const cleanCode = (s) => [...String(s ?? '').toUpperCase()].filter((c) => CODE_CHARS.includes(c)).join('').slice(0, CODE_LENGTH);
// People pick a name from this list. Nobody can type one, so nobody can type anything else either. (16, as many as the server knows.)
export const NICKS = ['Joey', 'Rocket', 'Tiger', 'Comet', 'Falcon', 'Turbo', 'Wizard', 'Shark', 'Thunder', 'Panther', 'Ninja', 'Captain', 'Dragon', 'Blaze', 'Cobra', 'Legend'];
export const FRAME = { STATE: 1, INPUT: 3 };
