import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

describe('retired dashboard cache', () => {
  it('activates immediately, removes only home caches, refreshes once and unregisters', async () => {
    const handlers: Record<string,(event:{waitUntil:(p:Promise<void>)=>void})=>void> = {};
    const remove=vi.fn().mockResolvedValue(true), navigate=vi.fn().mockResolvedValue(null), unregister=vi.fn().mockResolvedValue(true);
    const skipWaiting=vi.fn(),claim=vi.fn().mockResolvedValue(null);
    runInNewContext(readFileSync('public/home-sw.js','utf8'), {
      self:{registration:{scope:'https://jointidy.co/dashboard',unregister},skipWaiting,clients:{claim,matchAll:async()=>[{url:'https://jointidy.co/dashboard',navigate}]},addEventListener:(type:string,fn:typeof handlers[string])=>{handlers[type]=fn;}},
      caches:{keys:async()=>['tidy-home-pages','tidy-home-assets','tidy-pro-assets','firebase-messaging','workbox-precache-v2-https://jointidy.co/dashboard'],delete:remove},
    });
    handlers.install({waitUntil:()=>{}}); let pending:Promise<void>=Promise.resolve();
    handlers.activate({waitUntil:p=>{pending=p;}}); await pending;
    expect(skipWaiting).toHaveBeenCalledOnce(); expect(claim).toHaveBeenCalledOnce();
    expect(remove.mock.calls.map(c=>c[0])).toEqual(['tidy-home-pages','tidy-home-assets','workbox-precache-v2-https://jointidy.co/dashboard']);
    expect(navigate).toHaveBeenCalledExactlyOnceWith('https://jointidy.co/dashboard'); expect(unregister).toHaveBeenCalledOnce();
  });
  it('unregisters even if cache storage fails', async () => {
    const handlers:Record<string,(e:{waitUntil:(p:Promise<void>)=>void})=>void>={}; const unregister=vi.fn().mockResolvedValue(true);
    runInNewContext(readFileSync('public/home-sw.js','utf8'),{self:{registration:{scope:'https://jointidy.co/dashboard',unregister},addEventListener:(type:string,fn:typeof handlers[string])=>{handlers[type]=fn;}},caches:{keys:async()=>{throw new Error('Unavailable');}}});
    let pending:Promise<void>=Promise.resolve();handlers.activate({waitUntil:p=>{pending=p;}});
    await expect(pending).rejects.toThrow('Unavailable'); expect(unregister).toHaveBeenCalledOnce();
  });
  it.each(['public/home-sw.js', 'public/sw.js'])('finishes activation without waiting for a blocked navigation: %s', async path => {
    const handlers: Record<string, (event: { waitUntil: (p: Promise<void>) => void }) => void> = {};
    const unregister = vi.fn().mockResolvedValue(true);
    const navigate = vi.fn(() => new Promise(() => {}));
    runInNewContext(readFileSync(path, 'utf8'), {
      self: { registration: { scope: 'https://jointidy.co/', unregister }, clients: { claim: async () => {}, matchAll: async () => [{ url: 'https://jointidy.co/dashboard', navigate }] }, addEventListener: (type: string, fn: typeof handlers[string]) => { handlers[type] = fn; } },
      caches: { keys: async () => [], delete: async () => true },
    });
    let pending: Promise<void> = Promise.resolve();
    handlers.activate({ waitUntil: p => { pending = p; } });
    await pending;
    expect(navigate).toHaveBeenCalledExactlyOnceWith('https://jointidy.co/dashboard');
    expect(unregister).toHaveBeenCalledOnce();
  });
});