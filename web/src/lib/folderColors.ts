export const folderColors = [
  'gray',
  'red',
  'orange',
  'yellow',
  'green',
  'teal',
  'blue',
  'purple',
  'pink',
] as const;
export type FolderColor = (typeof folderColors)[number];

export interface TreeNode {
  /** Unique path, e.g. `/projects/acme` */
  value: string;
  label: string;
  /** Present = folder (may be empty); absent = file */
  children?: TreeNode[];
  color?: FolderColor;
  emoji?: string;
}
