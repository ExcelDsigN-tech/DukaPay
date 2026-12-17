/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.up = (pgm) => {
  pgm.sql(`
    COMMENT ON COLUMN notifications.type IS
      'loan_approved | repayment_due | repayment_confirmed | loan_defaulted | loan_liquidated | score_changed | cash_pickup_ready | cash_pickup_redeemed';
  `);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.down = (pgm) => {
  pgm.sql(`
    COMMENT ON COLUMN notifications.type IS
      'loan_approved | repayment_due | repayment_confirmed | loan_defaulted | score_changed';
  `);
};
