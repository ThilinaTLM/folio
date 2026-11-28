import { redirect } from '@sveltejs/kit';

// The app lives under /files (the (app) route group).
export function load() {
  redirect(307, '/files');
}
