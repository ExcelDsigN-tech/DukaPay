import { describe, it, expect, jest, beforeEach, afterEach } from '@jest/globals';

type QueryResult = { rows: Record<string, unknown>[]; rowCount: number };
const mockQuery = jest.fn<(sql: string, params?: unknown[]) => Promise<QueryResult>>();

jest.unstable_mockModule('../../db/connection.js', () => ({
  query: mockQuery,
}));

jest.unstable_mockModule('twilio', () => ({
  default: jest.fn(() => ({ messages: { create: jest.fn() } })),
}));

jest.unstable_mockModule('@sendgrid/mail', () => ({
  default: { setApiKey: jest.fn(), send: jest.fn() },
}));

const { notificationService } = await import('../notificationService.js');

describe('notificationService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('createNotification', () => {
    it('sets actionUrl from loanId when not explicitly provided', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 1,
            user_id: 'user1',
            type: 'loan_approved',
            title: 'Loan Approved',
            message: 'Your loan has been approved',
            loan_id: 42,
            action_url: '/loans/42',
            read: false,
            status: 'unread',
            created_at: new Date('2026-05-28T12:00:00.000Z'),
          },
        ],
        rowCount: 1,
      });

      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            email: null,
            phone: null,
            email_enabled: false,
            sms_enabled: false,
          },
        ],
        rowCount: 1,
      });

      const notification = await notificationService.createNotification({
        userId: 'user1',
        type: 'loan_approved',
        title: 'Loan Approved',
        message: 'Your loan has been approved',
        loanId: 42,
      });

      expect(notification?.actionUrl).toBe('/loans/42');
      const insertCall = mockQuery.mock.calls[0] as [string, unknown[]];
      expect(insertCall[1]).toContain('/loans/42');
    });

    it('uses explicit actionUrl over loanId when provided', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 2,
            user_id: 'user2',
            type: 'repayment_confirmed',
            title: 'Remittance Sent',
            message: 'Remittance submitted',
            loan_id: null,
            action_url: '/remittances/99',
            read: false,
            status: 'unread',
            created_at: new Date('2026-05-28T12:00:00.000Z'),
          },
        ],
        rowCount: 1,
      });

      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            email: null,
            phone: null,
            email_enabled: false,
            sms_enabled: false,
          },
        ],
        rowCount: 1,
      });

      const notification = await notificationService.createNotification({
        userId: 'user2',
        type: 'repayment_confirmed',
        title: 'Remittance Sent',
        message: 'Remittance submitted',
        actionUrl: '/remittances/99',
      });

      expect(notification?.actionUrl).toBe('/remittances/99');
    });

    it('returns null actionUrl when neither loanId nor actionUrl provided', async () => {
      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            id: 3,
            user_id: 'user3',
            type: 'score_changed',
            title: 'Score Changed',
            message: 'Your score changed',
            loan_id: null,
            action_url: null,
            read: false,
            status: 'unread',
            created_at: new Date('2026-05-28T12:00:00.000Z'),
          },
        ],
        rowCount: 1,
      });

      mockQuery.mockResolvedValueOnce({
        rows: [
          {
            email: null,
            phone: null,
            email_enabled: false,
            sms_enabled: false,
          },
        ],
        rowCount: 1,
      });

      const notification = await notificationService.createNotification({
        userId: 'user3',
        type: 'score_changed',
        title: 'Score Changed',
        message: 'Your score changed',
      });

      expect(notification?.actionUrl).toBeUndefined();
    });
  });

  describe('createNotification preferences', () => {
    const row = (inAppEnabled: boolean | null) => ({
      id: 7,
      user_id: 'user4',
      type: 'loan_approved',
      title: 'Loan Approved',
      message: 'Your loan has been approved',
      loan_id: null,
      action_url: null,
      read: false,
      status: 'unread',
      created_at: new Date('2026-05-28T12:00:00.000Z'),
      in_app_enabled: inAppEnabled,
    });
    const externalPrefs = {
      rows: [{ email: null, phone: null, email_enabled: false, sms_enabled: false }],
      rowCount: 1,
    };
    const params = {
      userId: 'user4',
      type: 'loan_approved' as const,
      title: 'Loan Approved',
      message: 'Your loan has been approved',
    };
    let stream: { write: jest.Mock };
    let unsubscribe: () => void;

    beforeEach(() => {
      stream = { write: jest.fn() };
      unsubscribe = notificationService.subscribe(
        'user4',
        stream as unknown as Parameters<typeof notificationService.subscribe>[1],
      );
    });

    afterEach(() => unsubscribe());

    it('guards the insert on the per-type override for this type', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [row(true)], rowCount: 1 });
      mockQuery.mockResolvedValueOnce(externalPrefs);

      await notificationService.createNotification(params);

      const [sql, values] = mockQuery.mock.calls[0] as [string, unknown[]];
      expect(sql).toContain("per_type_overrides ->> $2::text = 'false'");
      expect(values?.[1]).toBe('loan_approved');
    });

    it.each(['cash_pickup_ready', 'cash_pickup_redeemed'] as const)(
      'applies the per-type override for %s',
      async (type) => {
        mockQuery.mockResolvedValueOnce({
          rows: [{ ...row(true), type }],
          rowCount: 1,
        });
        mockQuery.mockResolvedValueOnce(externalPrefs);

        const notification = await notificationService.createNotification({ ...params, type });

        const [sql, values] = mockQuery.mock.calls[0] as [string, unknown[]];
        expect(sql).toContain("per_type_overrides ->> $2::text = 'false'");
        expect(values?.[1]).toBe(type);
        expect(notification?.type).toBe(type);
      },
    );

    it('skips every channel when the type is turned off', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [], rowCount: 0 });

      const notification = await notificationService.createNotification(params);

      expect(notification).toBeNull();
      expect(mockQuery).toHaveBeenCalledTimes(1);
      expect(stream.write).not.toHaveBeenCalled();
    });

    it('stores but does not push when in-app is off', async () => {
      mockQuery.mockResolvedValueOnce({ rows: [row(false)], rowCount: 1 });
      mockQuery.mockResolvedValueOnce(externalPrefs);

      const notification = await notificationService.createNotification(params);

      expect(notification?.id).toBe(7);
      expect(stream.write).not.toHaveBeenCalled();
      expect(mockQuery).toHaveBeenCalledTimes(2);
    });

    it.each([true, null])('pushes when in-app is %s', async (inAppEnabled) => {
      mockQuery.mockResolvedValueOnce({ rows: [row(inAppEnabled)], rowCount: 1 });
      mockQuery.mockResolvedValueOnce(externalPrefs);

      await notificationService.createNotification(params);

      expect(stream.write).toHaveBeenCalledTimes(1);
    });
  });

  describe('notifyAdmins', () => {
    const originalAdminWallets = process.env.ADMIN_WALLETS;
    const originalAdminEmail = process.env.ADMIN_EMAIL;

    afterEach(() => {
      if (originalAdminWallets === undefined) {
        delete process.env.ADMIN_WALLETS;
      } else {
        process.env.ADMIN_WALLETS = originalAdminWallets;
      }
      if (originalAdminEmail === undefined) {
        delete process.env.ADMIN_EMAIL;
      } else {
        process.env.ADMIN_EMAIL = originalAdminEmail;
      }
    });

    const makeNotificationRow = (userId: string, loanId: number | null) => ({
      id: 1,
      user_id: userId,
      type: 'loan_defaulted',
      title: 'Loan Default',
      message: 'A loan has defaulted',
      loan_id: loanId,
      action_url: loanId != null ? `/loans/${loanId}` : null,
      read: false,
      status: 'unread',
      created_at: new Date('2026-05-28T12:00:00.000Z'),
    });

    it('inserts a notification for each wallet in ADMIN_WALLETS without querying role', async () => {
      process.env.ADMIN_WALLETS = 'wallet1,wallet2';
      delete process.env.ADMIN_EMAIL;

      mockQuery
        .mockResolvedValueOnce({
          rows: [makeNotificationRow('wallet1', 99)],
          rowCount: 1,
        })
        .mockResolvedValueOnce({
          rows: [makeNotificationRow('wallet2', 99)],
          rowCount: 1,
        });

      await notificationService.notifyAdmins({
        title: 'Loan Default',
        message: 'A loan has defaulted',
        loanId: 99,
      });

      const sqls = (mockQuery.mock.calls as [string, unknown[]][]).map((c) => c[0]);
      expect(sqls.some((s) => s.includes('WHERE role'))).toBe(false);
      expect(mockQuery).toHaveBeenCalledTimes(2);

      const params0 = (mockQuery.mock.calls[0]?.[1] ?? []) as unknown[];
      const params1 = (mockQuery.mock.calls[1]?.[1] ?? []) as unknown[];
      expect(params0[0]).toBe('wallet1');
      expect(params1[0]).toBe('wallet2');
    });

    it('does nothing when ADMIN_WALLETS is unset', async () => {
      delete process.env.ADMIN_WALLETS;
      delete process.env.ADMIN_EMAIL;

      await notificationService.notifyAdmins({
        title: 'Test',
        message: 'Test',
      });

      expect(mockQuery).not.toHaveBeenCalled();
    });

    it('does nothing when ADMIN_WALLETS is empty or whitespace-only', async () => {
      process.env.ADMIN_WALLETS = ' , , ';
      delete process.env.ADMIN_EMAIL;

      await notificationService.notifyAdmins({
        title: 'Test',
        message: 'Test',
      });

      expect(mockQuery).not.toHaveBeenCalled();
    });
  });
});
