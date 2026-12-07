import { describe, expect, test } from 'bun:test';

import { isLoopback, normalizeServerUrl, probeServer, rewriteLoopback } from './server';

describe('normalizeServerUrl', () => {
  test.each([
    ['localhost:8000', 'http://localhost:8000'],
    ['  192.168.1.20:8000/ ', 'http://192.168.1.20:8000'],
    ['http://elsewhere.home', 'http://elsewhere.home'],
    ['https://social.example/api/v1/', 'https://social.example'],
    ['https://social.example/elsewhere/api', 'https://social.example/elsewhere'],
    ['HTTP://Example.com:80', 'http://example.com'],
  ])('%p → %p', (input, expected) => {
    expect(normalizeServerUrl(input)).toBe(expected);
  });

  test.each(['', '   ', 'ftp://example.com', 'http://'])('rejects %p', (input) => {
    expect(() => normalizeServerUrl(input)).toThrow();
  });
});

describe('probeServer', () => {
  const respond = (status: number, body: unknown) => (async () =>
    new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

  test('returns the instance name', async () => {
    expect(await probeServer('http://a', respond(200, { status: 'ok', instance: 'The Commons' }))).toEqual({
      url: 'http://a',
      name: 'The Commons',
    });
  });

  test('rejects servers that are not Elsewhere', async () => {
    await expect(probeServer('http://a', respond(404, { detail: 'nope' }))).rejects.toThrow('doesn’t look like');
    await expect(probeServer('http://a', respond(200, '<html>'))).rejects.toThrow('doesn’t look like');
  });

  test('explains network failures', async () => {
    const down = (async () => {
      throw new TypeError('Network request failed');
    }) as unknown as typeof fetch;
    await expect(probeServer('http://a', down)).rejects.toThrow('Couldn’t reach http://a');
  });
});

describe('rewriteLoopback', () => {
  test('points localhost at the dev machine, keeping the port', () => {
    expect(rewriteLoopback('http://localhost:8000', '192.168.1.10:8081')).toBe('http://192.168.1.10:8000');
    expect(rewriteLoopback('http://127.0.0.1:8000', '192.168.1.10:8081')).toBe('http://192.168.1.10:8000');
  });

  test('leaves other hosts and missing dev hosts alone', () => {
    expect(rewriteLoopback('https://social.example', '192.168.1.10:8081')).toBe('https://social.example');
    expect(rewriteLoopback('http://localhost:8000', null)).toBe('http://localhost:8000');
    expect(rewriteLoopback('http://localhost:8000', 'localhost:8081')).toBe('http://localhost:8000');
    expect(rewriteLoopback('', '192.168.1.10:8081')).toBe('');
  });

  test('isLoopback', () => {
    expect(isLoopback('http://localhost:8000')).toBe(true);
    expect(isLoopback('http://192.168.1.10:8000')).toBe(false);
  });
});
