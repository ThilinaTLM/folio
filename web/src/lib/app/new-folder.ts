/** Create a folder from a typed name (`a/b/c` makes the missing parents). Used by the graph's naming node. */
import { goto } from '$app/navigation';
import { toast } from '@ui-sdk/svelte/toast';
import { store, type Id } from '#lib/store/index.ts';

/** Returns an error message to show next to the field, or nothing when the folder was created. */
export function createFolderIn(parentId: Id, raw: string): string | undefined {
  const parts = raw
    .split('/')
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return 'Enter a name.';
  let at = parentId;
  if (parts.length > 1) {
    const up = store.ensureFolders(parts.slice(0, -1).join('/'), at);
    if (!up.ok) return up.error;
    at = up.value.id;
  }
  const res = store.createFolder({ parentId: at, name: parts.at(-1)! });
  if (!res.ok) return res.error;
  const created = res.value;
  void res.done?.then(
    (ok) =>
      ok &&
      toast(`Created “${created.name}”`, {
        action: {
          label: 'Open',
          onAction: () => goto(store.hrefOf(store.item(created.id) ?? created)),
        },
      }),
  );
}
