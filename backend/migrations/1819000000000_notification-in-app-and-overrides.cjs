/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {Promise<void> | void}
 */
exports.up = (pgm) => {
  pgm.addColumns('user_profiles', {
    in_app_enabled: {
      type: 'boolean',
      notNull: true,
      default: true,
      comment: 'Whether in-app notifications are enabled',
    },
    per_type_overrides: {
      type: 'jsonb',
      notNull: true,
      default: pgm.func("'{}'::jsonb"),
      comment: 'Per-event notification toggles keyed by notification type',
    },
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {Promise<void> | void}
 */
exports.down = (pgm) => {
  pgm.dropColumns('user_profiles', ['in_app_enabled', 'per_type_overrides']);
};
