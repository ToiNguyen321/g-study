/** Presentation is independent of read/dismiss state, so an expired toast stays available in the inbox without repeating after restart. */
export const updateNoticePresentationMigration = [
  'ALTER TABLE remote_update_notices ADD COLUMN presented_at TEXT',
];
