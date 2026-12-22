import { jest } from '@jest/globals';
import {
  Account,
  Address,
  BASE_FEE,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  nativeToScVal,
} from '@stellar/stellar-sdk';

const mockQuery = jest.fn();
const mockGetClient = jest.fn();
const mockClientQuery = jest.fn();
const mockCreateNotification = jest.fn();
const mockBuildAgentVaultTx = jest.fn();
const mockSubmitSignedTx = jest.fn();
const mockValidateBurnFloatTx = jest.fn();
const mockDecryptField = jest.fn().mockResolvedValue('ABCD2345');

const agentKeypair = Keypair.random();
const otherAgent = Keypair.random();
const recipientKeypair = Keypair.random();

jest.unstable_mockModule('../db/connection.js', () => ({
  default: { query: mockQuery },
  pool: { query: mockQuery, connect: jest.fn(), end: jest.fn() },
  query: mockQuery,
  getClient: mockGetClient,
  closePool: jest.fn(),
  withTransaction: jest.fn(),
}));

jest.unstable_mockModule('../config/stellar.js', () => ({
  getStellarNetworkPassphrase: () => Networks.TESTNET,
  createSorobanRpcServer: jest.fn(),
}));

jest.unstable_mockModule('../services/sorobanService.js', () => ({
  sorobanService: {
    buildAgentVaultTx: mockBuildAgentVaultTx,
    submitSignedTx: mockSubmitSignedTx,
    validateBurnFloatTx: mockValidateBurnFloatTx,
  },
}));

jest.unstable_mockModule('../services/notificationService.js', () => ({
  notificationService: { createNotification: mockCreateNotification },
}));

jest.unstable_mockModule('../services/piiCrypto.js', () => ({
  deserializeEncryptedField: jest.fn(() => ({
    ciphertext: Buffer.from('encrypted'),
    gcm_nonce: Buffer.alloc(12),
    dek_wrapped: Buffer.alloc(28),
    dek_kek_id: 'test-kek',
  })),
  decryptField: mockDecryptField,
  encryptField: jest.fn().mockResolvedValue({
    ciphertext: Buffer.from('encrypted'),
    gcm_nonce: Buffer.alloc(12),
    dek_wrapped: Buffer.alloc(28),
    dek_kek_id: 'test-kek',
  }),
  serializeEncryptedField: jest.fn(() => 'pii:v1:test-kek'),
}));

const { cashPickupService } = await import('../services/cashPickupService.js');

const creditedClaim = {
  id: '11111111-1111-4111-8111-111111111111',
  remittance_id: '22222222-2222-4222-8222-222222222222',
  recipient_address: recipientKeypair.publicKey(),
  agent_address: agentKeypair.publicKey(),
  amount_stroops: '500000000',
  status: 'credited',
  redeem_code: 'pii:v1:test-kek',
  mint_tx_hash: 'tx-mint-1',
  burn_tx_hash: null,
  mint_attempts: 1,
  mint_error: null,
  redeem_attempts: 0,
  redeem_locked_at: null,
  credited_at: new Date(),
  redeemed_at: null,
  created_at: new Date(),
  updated_at: new Date(),
};

let redeemClaim: Record<string, unknown>;

function setRedeemClaim(overrides: Record<string, unknown> = {}) {
  redeemClaim = { ...creditedClaim, ...overrides };
  mockClientQuery.mockImplementation(async (sql: string, params?: unknown[]) => {
    if (sql.startsWith('SELECT * FROM remittance_claims')) {
      return { rows: [redeemClaim], rowCount: 1 };
    }
    if (sql.includes('SET redeem_attempts = $2')) {
      redeemClaim = {
        ...redeemClaim,
        redeem_attempts: params?.[1],
        redeem_locked_at: params?.[2] ? new Date() : null,
      };
      return { rows: [], rowCount: 1 };
    }
    if (sql.includes('SET redeem_attempts = 0')) {
      redeemClaim = { ...redeemClaim, redeem_attempts: 0, redeem_locked_at: null };
      return { rows: [], rowCount: 1 };
    }
    return { rows: [], rowCount: 0 };
  });
  mockGetClient.mockResolvedValue({ query: mockClientQuery, release: jest.fn() });
}

function signedBurnTx(signer: Keypair) {
  const tx = new TransactionBuilder(new Account(signer.publicKey(), '1'), {
    fee: BASE_FEE,
    networkPassphrase: Networks.TESTNET,
  })
    .addOperation(
      Operation.invokeContractFunction({
        contract: 'CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABSC4',
        function: 'burn_float',
        args: [
          Address.fromString(signer.publicKey()).toScVal(),
          nativeToScVal(500000000n, { type: 'i128' }),
        ],
      }),
    )
    .setTimeout(30)
    .build();
  tx.sign(signer);
  return tx.toXDR();
}

describe('Cash pickup redeem with one-time code and burn_float (#950)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    setRedeemClaim();
  });

  it('recipient sees credited balance and one-time code', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [creditedClaim] });

    const claims = await cashPickupService.getClaimsForRecipient(recipientKeypair.publicKey());

    expect(claims).toHaveLength(1);
    expect(claims[0]?.amount).toBe(50);
    expect(claims[0]?.redeemCode).toBe('ABCD2345');
  });

  it('still shows and redeems a plaintext code stored by the previous release', async () => {
    const plaintextClaim = { ...creditedClaim, redeem_code: 'WXYZ6789' };
    mockQuery.mockResolvedValue({ rows: [plaintextClaim] });

    const claims = await cashPickupService.getClaimsForRecipient(recipientKeypair.publicKey());
    expect(claims[0]?.redeemCode).toBe('WXYZ6789');
    setRedeemClaim({ redeem_code: 'WXYZ6789' });

    await expect(
      cashPickupService.verifyClaimForRedeem(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'wxyz6789',
      ),
    ).resolves.toMatchObject(plaintextClaim);
    await expect(
      cashPickupService.verifyClaimForRedeem(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'ABCD2345',
      ),
    ).rejects.toThrow('Invalid one-time redemption code');
    expect(mockDecryptField).not.toHaveBeenCalled();
    mockQuery.mockReset();
  });

  it('builds burn_float for exact claim amount_stroops when code matches', async () => {
    mockBuildAgentVaultTx.mockResolvedValueOnce({ unsignedTxXdr: 'unsigned-xdr' });

    const res = await cashPickupService.buildRedeemBurnFloatTx(
      creditedClaim.id,
      agentKeypair.publicKey(),
      'abcd2345',
    );

    expect(res.amountStroops).toBe('500000000');
    expect(mockBuildAgentVaultTx).toHaveBeenCalledWith(
      agentKeypair.publicKey(),
      'burn_float',
      agentKeypair.publicKey(),
      500000000n,
    );
  });

  it('transitions claim to redeemed only after burn_float confirms', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [{ ...creditedClaim, status: 'redeemed', burn_tx_hash: 'tx-burn-1' }],
    });
    mockSubmitSignedTx.mockResolvedValueOnce({ txHash: 'tx-burn-1', status: 'SUCCESS' });

    const redeemed = await cashPickupService.confirmRedeemBurnFloat(
      creditedClaim.id,
      agentKeypair.publicKey(),
      'ABCD2345',
      signedBurnTx(agentKeypair),
    );

    expect(redeemed.status).toBe('redeemed');
    expect(redeemed.burnTxHash).toBe('tx-burn-1');
    expect(mockValidateBurnFloatTx).toHaveBeenCalledWith(
      expect.any(String),
      agentKeypair.publicKey(),
      500000000n,
    );
    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'cash_pickup_redeemed' }),
    );
  });

  it('does not submit or redeem when the signed tx is not the exact burn_float', async () => {
    mockValidateBurnFloatTx.mockImplementationOnce(() => {
      throw new Error('signedTxXdr does not match burn_float: contract arguments');
    });

    await expect(
      cashPickupService.confirmRedeemBurnFloat(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'ABCD2345',
        signedBurnTx(agentKeypair),
      ),
    ).rejects.toThrow(/contract arguments/);
    expect(mockSubmitSignedTx).not.toHaveBeenCalled();
    expect(mockQuery).not.toHaveBeenCalled();
  });

  it('records a wrong code from the confirm endpoint before returning the error', async () => {
    await expect(
      cashPickupService.confirmRedeemBurnFloat(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'WRONGCOD',
        signedBurnTx(agentKeypair),
      ),
    ).rejects.toThrow(/Invalid one-time redemption code/);

    expect(redeemClaim.redeem_attempts).toBe(1);
    expect(mockSubmitSignedTx).not.toHaveBeenCalled();
  });

  it('rejects double redemption and wrong agent or wrong code', async () => {
    setRedeemClaim({ status: 'redeemed' });
    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'ABCD2345',
      ),
    ).rejects.toThrow(/already been redeemed/);

    setRedeemClaim();
    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        otherAgent.publicKey(),
        'ABCD2345',
      ),
    ).rejects.toThrow(/not the assigned agent/);

    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'WRONGCOD',
      ),
    ).rejects.toThrow(/Invalid one-time redemption code/);
    expect(redeemClaim.redeem_attempts).toBe(1);
  });

  it('keeps the existing uncredited-claim error', async () => {
    setRedeemClaim({ status: 'pending_mint' });

    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'ABCD2345',
      ),
    ).rejects.toThrow(/Claim is pending_mint and cannot be redeemed/);

    expect(redeemClaim.redeem_attempts).toBe(0);
  });

  it('locks a claim after five wrong codes and rejects a correct code while locked', async () => {
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      await expect(
        cashPickupService.buildRedeemBurnFloatTx(
          creditedClaim.id,
          agentKeypair.publicKey(),
          'WRONGCOD',
        ),
      ).rejects.toThrow(/Invalid one-time redemption code/);
    }
    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'WRONGCOD',
      ),
    ).rejects.toThrow(/locked/);
    expect(redeemClaim.redeem_attempts).toBe(5);
    expect(redeemClaim.redeem_locked_at).toBeInstanceOf(Date);
    await expect(
      cashPickupService.buildRedeemBurnFloatTx(
        creditedClaim.id,
        agentKeypair.publicKey(),
        'ABCD2345',
      ),
    ).rejects.toThrow(/locked/);
  });

  it('accepts a correct code after fewer than five wrong attempts', async () => {
    for (let attempt = 0; attempt < 4; attempt += 1) {
      await expect(
        cashPickupService.buildRedeemBurnFloatTx(
          creditedClaim.id,
          agentKeypair.publicKey(),
          'WRONGCOD',
        ),
      ).rejects.toThrow(/Invalid one-time redemption code/);
    }
    mockBuildAgentVaultTx.mockResolvedValueOnce({ unsignedTxXdr: 'unsigned-xdr' });
    await cashPickupService.buildRedeemBurnFloatTx(
      creditedClaim.id,
      agentKeypair.publicKey(),
      'ABCD2345',
    );
    expect(redeemClaim.redeem_attempts).toBe(4);
    expect(redeemClaim.redeem_locked_at).toBeNull();
  });

  it('unlocks a claim and clears its attempt count', async () => {
    setRedeemClaim({ redeem_attempts: 5, redeem_locked_at: new Date() });
    await cashPickupService.unlockClaim(creditedClaim.id);
    expect(redeemClaim.redeem_attempts).toBe(0);
    expect(redeemClaim.redeem_locked_at).toBeNull();
  });

  it('reports a locked status on the agent claim list only while redeem_locked_at is set', async () => {
    mockQuery.mockResolvedValueOnce({
      rows: [
        { ...creditedClaim, redeem_attempts: 5, redeem_locked_at: new Date() },
        { ...creditedClaim, id: 'locked-2' },
      ],
    });

    const claims = await cashPickupService.getClaimsForAgent(agentKeypair.publicKey());

    expect(claims[0]?.status).toBe('locked');
    expect(claims[1]?.status).toBe('credited');
  });

  it('confirm returns the locked status instead of submitting a burn when the claim is locked', async () => {
    setRedeemClaim({ redeem_attempts: 5, redeem_locked_at: new Date() });

    const result = await cashPickupService.confirmRedeemBurnFloat(
      creditedClaim.id,
      agentKeypair.publicKey(),
      'ABCD2345',
      signedBurnTx(agentKeypair),
    );

    expect(result.status).toBe('locked');
    expect(mockSubmitSignedTx).not.toHaveBeenCalled();
    expect(mockValidateBurnFloatTx).not.toHaveBeenCalled();
  });

  it('confirm reports locked, not credited, on the wrong code that locks the claim', async () => {
    setRedeemClaim({ redeem_attempts: 4 });

    const result = await cashPickupService.confirmRedeemBurnFloat(
      creditedClaim.id,
      agentKeypair.publicKey(),
      'WRONGCOD',
      signedBurnTx(agentKeypair),
    );

    expect(redeemClaim.redeem_locked_at).toBeInstanceOf(Date);
    expect(result.status).toBe('locked');
    expect(mockSubmitSignedTx).not.toHaveBeenCalled();
  });

  it('uses the cash pickup ready notification type when a claim is credited', async () => {
    mockQuery.mockResolvedValueOnce({ rows: [{ ...creditedClaim, redeem_code: 'NEWCODE' }] });
    const pendingClaim = { ...creditedClaim, status: 'pending_mint' as const };

    await cashPickupService.creditClaim(pendingClaim, 'tx-mint-2');

    expect(mockCreateNotification).toHaveBeenCalledWith(
      expect.objectContaining({ type: 'cash_pickup_ready' }),
    );
  });
});
