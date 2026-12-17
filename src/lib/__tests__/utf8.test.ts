import { utf8Decode, utf8Encode } from '../utf8';

describe('utf8 used by the encrypted storage', () => {
  it.each(['abc', 'Pressão ação ç', 'Dor no peito 😀👍', JSON.stringify({ n: 'Maria', e: '❤️🫀', x: [1, 2] })])('round-trips %p', (v) => {
    expect(utf8Decode(utf8Encode(v))).toBe(v);
  });
  it('matches the standard encoder', () => {
    const v = 'Olá 🫀';
    expect(Array.from(utf8Encode(v))).toEqual(Array.from(new TextEncoder().encode(v)));
  });
});
