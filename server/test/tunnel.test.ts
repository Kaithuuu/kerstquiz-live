import { describe, expect, it } from 'vitest';
import { scanTryCloudflareChunk } from '../src/tunnelManager.js';

describe('TunnelManager chunk scanner', () => {
  it('detects trycloudflare.com URLs split across chunks and bounds tail buffer', () => {
    let tail = '';
    const chunks = [
      'INF Starting tunnel...\n|  https://frosty-santa-',
      '1234.trycloudf',
      'lare.com  |\n',
    ];

    let detected: string | null = null;
    for (const chunk of chunks) {
      const res = scanTryCloudflareChunk(tail, chunk, 64);
      tail = res.tail;
      expect(tail.length).toBeLessThanOrEqual(64);
      if (res.url) {
        detected = res.url;
      }
    }

    expect(detected).toBe('https://frosty-santa-1234.trycloudflare.com');
  });
});
