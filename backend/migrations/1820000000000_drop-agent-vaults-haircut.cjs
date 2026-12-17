/**
 * @type {import('node-pg-migrate').ColumnDefinitions | undefined}
 */
exports.shorthands = undefined;

/**
 * Issue #945: remove the unused `agent_vaults.haircut_bps` column added in
 * 1815000000000. Haircut and solvency bounds are read directly from the
 * `agent_vault` Soroban contract instead of an unpopulated DB default.
 *
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.up = (pgm) => {
  pgm.sql(`ALTER TABLE agent_vaults DROP COLUMN IF EXISTS haircut_bps`);
};

/**
 * @param pgm {import('node-pg-migrate').MigrationBuilder}
 * @returns {void}
 */
exports.down = (pgm) => {
  pgm.sql(`
    ALTER TABLE agent_vaults
      ADD COLUMN IF NOT EXISTS haircut_bps INTEGER NOT NULL DEFAULT 0
        CONSTRAINT agent_vaults_haircut_bps_range CHECK (haircut_bps BETWEEN 0 AND 10000)
  `);
};
