import assert from 'node:assert/strict';

// The release setting controls metadata and sharing only. Navigation follows the visited site.
const current = 'https://chameleonjp-lab.github.io';
const custom = 'https://chameleonjp.com';
export const publishedOrigin = process.env.LAB_PUBLIC_ORIGIN ?? current;
assert.ok([current, custom].includes(publishedOrigin), 'Invalid LAB_PUBLIC_ORIGIN');
export const otherOrigin = publishedOrigin === custom ? current : custom;
