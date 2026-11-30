import { describe, expect, it } from 'vitest';
import { subtypeOf } from './FileIcon.svelte';

describe('subtypeOf', () => {
  it.each([
    'a.txt',
    'a.json',
    'x.css',
    'App.jsx',
    'App.tsx',
    'A.java',
    'a.c',
    'a.h',
    'a.cpp',
    'a.rb',
    'a.php',
    'a.toml',
    'a.ini',
    '.env',
    '.env.local',
    'a.env',
    'a.sql',
    'Dockerfile',
    'sub/Makefile',
    '.gitignore',
    'Dockerfile.dev',
    'server.LOG',
  ])('%s is text', (n) => expect(subtypeOf(n)).toBe('text'));
  it.each([
    ['a.png', 'image'],
    ['a.pdf', 'pdf'],
    ['a.zip', 'archive'],
    ['a.svg', 'image'],
    ['noext', 'none'],
    ['a.bin', 'none'],
  ])('%s is %s', (n, t) => expect(subtypeOf(n)).toBe(t));
});
