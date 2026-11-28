/**
 * What each signed-in URL shows. A folder URL is the graph itself; everything else is a window whose content is
 * a component from here. Add a page: write a component that renders `<Sheet title=…>` and add a case below.
 */
import type { Component } from 'svelte';
import {
  Clock,
  FileX,
  Keyboard,
  Link,
  Settings as SettingsIcon,
  ShieldCheck,
  Trash as Trash2,
} from '#lib/icons/index.ts';
import type { IconGlyph } from '#lib/components/index.ts';
import Admin from '#lib/app/pages/Admin.svelte';
import NotFound from '#lib/app/pages/NotFound.svelte';
import Recent from '#lib/app/pages/Recent.svelte';
import Settings from '#lib/app/pages/Settings.svelte';
import Shortcuts from '#lib/app/pages/Shortcuts.svelte';
import Shared from '#lib/app/pages/Shared.svelte';
import Trash from '#lib/app/pages/Trash.svelte';
import { store, type Item } from '#lib/store/index.ts';
import FileSheet from './FileSheet.svelte';
import type { Target, WinState } from './wm.svelte.ts';

export interface View {
  key: string;
  /** For the dock and the window list. */
  title: string;
  icon?: IconGlyph;
  item?: Item;
  size: 'reading' | 'wide';
  state?: WinState;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  component: Component<any>;
  props: Record<string, unknown>;
}

type Page = Omit<View, 'key' | 'props'> & { props?: Record<string, unknown> };
const pages: Record<string, Page> = {
  '/recent': { title: 'Recent', icon: Clock, size: 'reading', component: Recent },
  '/shared': { title: 'Shared links', icon: Link, size: 'wide', component: Shared },
  '/trash': { title: 'Trash', icon: Trash2, size: 'wide', component: Trash },
  '/shortcuts': {
    title: 'Keyboard shortcuts',
    icon: Keyboard,
    size: 'reading',
    component: Shortcuts,
  },
  '/admin': { title: 'Admin', icon: ShieldCheck, size: 'wide', component: Admin },
};
const sections = ['profile', 'password', 'appearance'];

/** Resolves an app URL (`/files/a/b.md?edit`, `/settings/tokens`). `null` for URLs outside the app. */
export function resolveView(
  href: string,
): ({ type: 'folder'; folderId: string } | ({ type: 'window' } & View)) | null {
  const url = new URL(href, 'http://x');
  const p = url.pathname.replace(/\/+$/, '') || '/';

  if (p === '/files' || p.startsWith('/files/')) {
    const path = decodeURIComponent(p.slice(6)) || '/';
    const item = store.resolve(path);
    if (item?.type === 'folder') return { type: 'folder', folderId: item.id };
    if (item?.type === 'file') {
      const wide = item.kind !== 'markdown' && item.kind !== 'file';
      return {
        type: 'window',
        key: `file:${item.id}`,
        title: item.name,
        item,
        size: wide ? 'wide' : 'reading',
        component: FileSheet,
        props: { file: item, edit: url.searchParams.has('edit') },
      };
    }
    return notFound(p);
  }
  if (pages[p]) return { type: 'window', key: p, ...pages[p], props: {} };
  if (p === '/settings' || p.startsWith('/settings/')) {
    const section = sections.includes(p.split('/')[2]) ? p.split('/')[2] : 'profile';
    return {
      type: 'window',
      key: 'settings',
      title: 'Settings',
      icon: SettingsIcon,
      size: 'wide',
      component: Settings,
      props: { section },
    };
  }
  return notFound(p);
}

function notFound(path: string) {
  return {
    type: 'window' as const,
    key: `missing:${path}`,
    title: 'Not found',
    icon: FileX,
    size: 'reading' as const,
    component: NotFound,
    props: { path },
  };
}

/** The window manager's view of a URL (no components). */
export function target(href: string): Target | null {
  const v = resolveView(href);
  if (!v) return null;
  if (v.type === 'folder') return v;
  return {
    type: 'window',
    key: v.key,
    size: v.size,
    state: v.state,
    folderId: v.item?.type === 'file' ? v.item.folderId : undefined,
  };
}
