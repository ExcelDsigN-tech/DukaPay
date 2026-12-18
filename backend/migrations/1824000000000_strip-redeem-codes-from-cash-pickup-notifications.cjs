/**
 * Cash pickup notifications created before #1035 carried the one-time redeem
 * code in plain text: "... is ready. Use one-time code XXXXXXXX at the
 * assigned agent." Rewrite them to the current wording, which has no code.
 *
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.up = (pgm) => {
  pgm.sql(String.raw`
    UPDATE notifications
       SET message = regexp_replace(
             message,
             '\. Use one-time code \S+ at the assigned agent\.',
             ' at the assigned agent.'
           )
     WHERE type = 'cash_pickup_ready'
       AND title = 'Cash Pickup Ready'
       AND message LIKE '%Use one-time code %';
  `);
};

/**
 * Deliberately a no-op: the removed codes are not stored anywhere else in
 * plain text, so they are not restored. Running down leaves the cleaned
 * messages as they are.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.down = () => {};
