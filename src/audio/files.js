// Sound files come as text inside JSON, because the play link does not hand out mp3 files.
export const bytes = (b64) => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
export async function json(path) { // three tries: phones drop a download now and then
  for (let n = 1; ; n++) try { const r = await fetch(new URL('../../sound/' + path, import.meta.url)); if (!r.ok) throw new Error(r.status); return await r.json(); } catch (e) { if (n > 2) throw e; await new Promise((ok) => setTimeout(ok, 900 * n)); }
}
// Speech is kept at its own rate, which takes half the memory of the phone's.
let small; try { small = new (globalThis.OfflineAudioContext ?? globalThis.webkitOfflineAudioContext)(1, 1, 24000); } catch { /* the phone's rate then */ }
export const decodeVoice = (c, buf) => small ? decode(small, buf.slice(0)).catch(() => decode(c, buf)) : decode(c, buf);
export const decode = (c, buf) => new Promise((ok, no) => { c.decodeAudioData(buf, ok, no)?.catch?.(no); }); // older Safari has no promise version
