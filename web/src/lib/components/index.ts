/**
 * Primitive component set. Import from here: `import { Button, Menu } from '#lib/components/index.ts'`.
 * Each wrapper sits on a ui-sdk part where one exists; styles live in styles/components.css.
 * Only what the app uses lives here; the gallery is /design/components.
 */
// Actions
export { default as Button } from './Button.svelte';
export { default as IconButton } from './IconButton.svelte';
// Inputs
export { default as Field } from './Field.svelte';
export { default as TextField } from './TextField.svelte';
export { default as SearchInput } from './SearchInput.svelte';
export { default as SegmentedControl } from './SegmentedControl.svelte';
// Overlays
export { default as Menu, type MenuEntry, type MenuGroup } from './Menu.svelte';
export { default as ActionGrid } from './ActionGrid.svelte';
export { default as MenuEntries } from './MenuEntries.svelte';
// Navigation
export { default as Breadcrumbs } from './Breadcrumbs.svelte';
export { default as SectionNav } from './SectionNav.svelte';
// Feedback
export { default as Toaster } from './Toaster.svelte';
export { default as Banner } from './Banner.svelte';
export { default as Spinner } from './Spinner.svelte';
export { default as Progress } from './Progress.svelte';
// Data display
export { default as Badge } from './Badge.svelte';
export { default as Kbd } from './Kbd.svelte';
export { default as CopyField } from './CopyField.svelte';
export { default as Avatar } from './Avatar.svelte';
export { default as List } from './List.svelte';
export { default as ListItem } from './ListItem.svelte';
export { default as Table } from './Table.svelte';
// Layout
export { default as Card } from './Card.svelte';
export { default as EmptyState } from './EmptyState.svelte';
// Icons and brand
export { default as Icon, type IconGlyph, type IconSize } from './Icon.svelte';
export { default as FileIcon } from './FileIcon.svelte';
export { default as FolderIcon } from './FolderIcon.svelte';
export { default as LogoMark } from './LogoMark.svelte';
export { default as Wordmark } from './Wordmark.svelte';
// Preferences
export { default as ColorSchemeSwitch } from './ColorSchemeSwitch.svelte';
