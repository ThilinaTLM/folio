/**
 * The canvas design language: content fills the window, controls float in islands, everything that isn't the
 * folder graph pops up as a sheet. Import from here: `import { Island, Pod, Tool } from '#lib/canvas/index.ts'`.
 * Guide: docs/architecture/canvas.md · gallery: /design/canvas.
 */
// Placement
export { default as Stage } from './Stage.svelte';
export { default as Island } from './Island.svelte';
export { stage, slots, tipSide, type Slot } from './stage.svelte.ts';
// Surfaces
export { default as Pod } from './Pod.svelte';
export { default as Sheet, useWindow, type WindowHandle } from './Sheet.svelte';
export { default as Windows } from './Windows.svelte';
export { wm, type Win, type WinState } from './wm.svelte.ts';
// Controls
export { default as Tool } from './Tool.svelte';
export { default as WindowGlyph } from './WindowGlyph.svelte';
export { default as Prompt } from './Prompt.svelte';
export { default as Places } from './Places.svelte';
// Content
export { default as Graph } from './Graph.svelte';
export { default as FolderCanvas } from './FolderCanvas.svelte';
export { default as FileSheet } from './FileSheet.svelte';
// Action grid (stream C): item menus as tiles + swatches + rows. Tool's `menu` and app/ContextMenu render it automatically
// for entries that carry a `group` (see MenuEntry in lib/components/Menu.svelte).
export { ActionGrid } from '#lib/components/index.ts';

// Overlays (anchored, instead of centred dialogs)
export { default as Flyout, type FlyoutAnchor } from './Flyout.svelte';
export { default as Confirm, type ConfirmRequest } from './Confirm.svelte';
export { default as InlineName } from './InlineName.svelte';
export { default as Chips } from './Chips.svelte';
export { default as Rows } from './Rows.svelte';
export { default as Row } from './Row.svelte';
