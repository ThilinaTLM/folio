ALTER TABLE `folders` ADD `builtin` text;--> statement-breakpoint
CREATE UNIQUE INDEX `folders_builtin` ON `folders` (`owner_id`,`builtin`) WHERE builtin IS NOT NULL AND deleted_at IS NULL;