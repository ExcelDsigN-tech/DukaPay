/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * Issue #974: count wrong redeem codes per cash pickup claim and record when
 * a claim was locked.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.up = (pgm) => {
  pgm.addColumns('remittance_claims', {
    redeem_attempts: { type: 'integer', notNull: true, default: 0 },
    redeem_locked_at: { type: 'timestamptz' },
  });
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.down = (pgm) => {
  pgm.dropColumns('remittance_claims', ['redeem_attempts', 'redeem_locked_at']);
};
