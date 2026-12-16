exports.up = (pgm) => {
  pgm.addColumns('remittance_claims', {
    redeem_attempts: { type: 'integer', notNull: true, default: 0 },
    redeem_locked_at: { type: 'timestamptz' },
  });
};
exports.down = (pgm) => {
  pgm.dropColumns('remittance_claims', ['redeem_attempts', 'redeem_locked_at']);
};
