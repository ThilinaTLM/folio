/**
 * App-level UI state shared by the shell, dialogs and screens. Open a dialog from anywhere:
 *   ui.newFolder(parentId)   ui.palette = true   ui.moveItems(items)   ui.shareItem(item)
 */
import type { Id, Item } from '#lib/store/index.ts';

class AppUi {
  palette = $state(false);
  shortcuts = $state(false);
  /** Mobile sidebar drawer. */
  nav = $state(false);
  newFolderOpen = $state(false);
  newFolderParent = $state<Id | null>(null);
  moveOpen = $state(false);
  moveTargets = $state<Item[]>([]);
  /** `true` = copy instead of move. */
  moveCopy = $state(false);
  shareOpen = $state(false);
  shareTarget = $state<Item | null>(null);
  /** Folder currently shown in the main area; "New" actions default to it. */
  currentFolderId = $state<Id | null>(null);
  /** Item that should enter inline rename (consumed by the listing). */
  renamingId = $state<Id | null>(null);

  newFolder(parentId: Id | null = this.currentFolderId) {
    this.newFolderParent = parentId;
    this.newFolderOpen = true;
  }
  moveItems(items: Item[], copy = false) {
    this.moveTargets = items;
    this.moveCopy = copy;
    this.moveOpen = true;
  }
  shareItem(item: Item) {
    this.shareTarget = item;
    this.shareOpen = true;
  }
  rename(item: Item) {
    this.renamingId = item.id;
  }
}

export const ui = new AppUi();
