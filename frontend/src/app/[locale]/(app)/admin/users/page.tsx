"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { useUserStore } from "../../../../stores/useUserStore";
import {
  useAdminUsers,
  useUpdateUserStatus,
  useUpdateUserRole,
  type AdminUser,
} from "../../../../hooks/useApi";
import { Button } from "../../../../components/ui/Button";
import { Modal } from "../../../../components/ui/Modal";
import { StatusIndicator } from "../../../../components/ui/StatusIndicator";

const ROLES = ["admin", "super_admin", "ops", "support", "borrower", "lender"] as const;

export default function AdminUsersPage() {
  const t = useTranslations("AdminUsers");
  const role = useUserStore((state) => state.user?.role);

  const { data, isLoading, isError } = useAdminUsers({ limit: 50 });
  const updateUserStatus = useUpdateUserStatus();
  const updateUserRole = useUpdateUserRole();

  const [actionUser, setActionUser] = useState<AdminUser | null>(null);
  const [actionType, setActionType] = useState<"suspend" | "activate" | null>(null);

  if (role && role !== "admin" && role !== "super_admin" && role !== "ops" && role !== "support") {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10">
        <div className="rounded-xl border border-line bg-surface p-6 text-sm text-danger">
          {t("forbidden")}
        </div>
      </div>
    );
  }

  const handleSuspend = (user: AdminUser) => {
    setActionUser(user);
    setActionType("suspend");
  };

  const handleActivate = (user: AdminUser) => {
    setActionUser(user);
    setActionType("activate");
  };

  const closeDialog = () => {
    setActionUser(null);
    setActionType(null);
  };

  const confirmAction = async () => {
    if (!actionUser || !actionType) return;

    await updateUserStatus.mutateAsync({
      publicKey: actionUser.publicKey,
      isSuspended: actionType === "suspend",
    });
    closeDialog();
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6 px-4 py-10">
      <div>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-2 text-sm text-fg-muted">{t("description")}</p>
      </div>

      {isLoading ? (
        <p className="text-sm text-fg-muted">{t("loading")}</p>
      ) : isError ? (
        <p className="text-sm text-danger">{t("error")}</p>
      ) : (
        <section className="overflow-x-auto rounded-xl border border-line bg-surface">
          <table className="min-w-full divide-y divide-line">
            <thead>
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("user")}
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("role")}
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("status")}
                </th>
                <th className="px-4 py-3 text-left text-xs font-medium text-fg-muted">
                  {t("kyc")}
                </th>
                <th className="px-4 py-3 text-right text-xs font-medium text-fg-muted">
                  {t("actions")}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {data?.users?.map((user) => (
                <tr key={user.id}>
                  <td className="px-4 py-3">
                    <p className="text-sm text-fg">
                      {user.displayName || user.email || t("noName")}
                    </p>
                    <p className="font-mono text-xs text-fg-muted">
                      {user.publicKey.slice(0, 8)}…{user.publicKey.slice(-4)}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <select
                      value={user.role}
                      aria-label={t("role")}
                      onChange={async (e) => {
                        await updateUserRole.mutateAsync({
                          publicKey: user.publicKey,
                          role: e.target.value,
                        });
                      }}
                      className="h-8 rounded-lg border border-line bg-surface px-2 text-sm text-fg focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-focus-ring"
                    >
                      {ROLES.map((r) => (
                        <option key={r} value={r}>
                          {r}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <StatusIndicator
                      label={user.isSuspended ? t("suspended") : t("active")}
                      tone={user.isSuspended ? "danger" : "success"}
                    />
                  </td>
                  <td className="px-4 py-3">
                    <StatusIndicator
                      label={user.kycVerified ? t("verified") : t("notVerified")}
                      tone={user.kycVerified ? "success" : "neutral"}
                    />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        user.isSuspended ? handleActivate(user) : handleSuspend(user)
                      }
                      className={`text-sm font-medium hover:underline ${
                        user.isSuspended ? "text-link" : "text-danger"
                      }`}
                    >
                      {user.isSuspended ? t("activate") : t("suspend")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <Modal
        isOpen={Boolean(actionUser && actionType)}
        onClose={closeDialog}
        title={actionType === "suspend" ? t("confirmSuspend") : t("confirmActivate")}
        size="sm"
      >
        <p className="text-sm text-fg-muted">
          {actionUser?.displayName || actionUser?.email || actionUser?.publicKey.slice(0, 8)}
        </p>
        <div className="mt-6 flex justify-end gap-3">
          <Button variant="outline" onClick={closeDialog}>
            {t("cancel")}
          </Button>
          <Button
            variant={actionType === "suspend" ? "danger" : "primary"}
            onClick={confirmAction}
            disabled={updateUserStatus.isPending}
          >
            {t("confirm")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
