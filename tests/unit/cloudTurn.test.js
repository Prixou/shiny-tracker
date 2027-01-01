import { afterEach, describe, it, expect, vi } from 'vitest';
import { inTurn } from '../../src/services/cloudTurn.js';

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks(); });

describe('échanges entre onglets', () => {
  it('chacun son tour ; un onglet gelé en plein échange ne bloque pas les autres', async () => {
    const held = { request: vi.fn((name, { signal }) => new Promise((_, refuse) => { signal.addEventListener('abort', () => refuse(signal.reason)); })) };
    vi.stubGlobal('navigator', { locks: held });
    const waited = new AbortController();
    vi.spyOn(AbortSignal, 'timeout').mockReturnValue(waited.signal);
    const work = vi.fn(async () => 'fait');
    const done = inTurn(work);
    expect(work).not.toHaveBeenCalled();
    waited.abort();
    expect(await done).toBe('fait');
    expect(work).toHaveBeenCalledTimes(1);
  });

  it('navigateur sans verrou : tout de suite', async () => {
    vi.stubGlobal('navigator', {});
    expect(await inTurn(async () => 'fait')).toBe('fait');
  });
});
