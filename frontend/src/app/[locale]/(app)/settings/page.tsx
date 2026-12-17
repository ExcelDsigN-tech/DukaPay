"use client";

import { useEffect, useState, type KeyboardEvent } from "react";
import { useTranslations } from "next-intl";
import { User, Wallet, Bell, Shield, Monitor, Crown, LogOut, CheckCheck, Copy } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { ConnectWalletButton } from "../../../components/ui/ConnectWalletButton";
import { Input } from "../../../components/ui/Input";
import { useLogout } from "../../../hooks/useLogout";
import { useWallet } from "../../../components/providers/WalletProvider";
import { GamificationSettings } from "../../../components/gamification/GamificationSettings";
import { useThemeStore } from "../../../stores/useThemeStore";
import {
  useWalletStore,
  selectWalletAddress,
  selectWalletNetwork,
} from "../../../stores/useWalletStore";
import { useUserStore, selectUser } from "../../../stores/useUserStore";
import {
  useNotificationPreferences,
  useUpdateNotificationPreferences,
  useUpdateUserProfile,
} from "../../../hooks/useApi";
import { COPY_FEEDBACK_RESET_MS } from "../../../components/ui";
// ─── Types ────────────────────────────────────────────────────────────────────

interface NotificationPrefs {
  loanApproved: boolean;
  repaymentDue: boolean;
  repaymentConfirmed: boolean;
  cashPickupReady: boolean;
  cashPickupRedeemed: boolean;
  loanDefaulted: boolean;
  scoreChanged: boolean;
  email: boolean;
  sms: boolean;
  inApp: boolean;
  phone: string;
}

const panel = "rounded-2xl border border-line bg-surface";
const quietButton =
  "inline-flex h-9 items-center gap-1.5 rounded-lg border border-line px-3 text-sm font-medium text-fg transition-colors hover:bg-subtle";

// ─── Section navigation ───────────────────────────────────────────────────────

const SECTIONS = [
  { id: "profile", icon: User },
  { id: "wallet", icon: Wallet },
  { id: "notifications", icon: Bell },
  { id: "security", icon: Shield },
  { id: "display", icon: Monitor },
  { id: "gamification", icon: Crown },
] as const;

type SectionId = (typeof SECTIONS)[number]["id"];

function settingsTabId(id: SectionId) {
  return `settings-tab-${id}`;
}

function settingsPanelId(id: SectionId) {
  return `settings-panel-${id}`;
}

// ─── Copy-to-clipboard helper ─────────────────────────────────────────────────

function CopyButton({ value }: { value: string }) {
  const t = useTranslations("Settings.copy");
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), COPY_FEEDBACK_RESET_MS);
    });
  };

  return (
    <button
      onClick={handleCopy}
      className="rounded-md p-1.5 text-fg-muted transition-colors hover:bg-subtle hover:text-fg"
      title={t("title")}
      aria-label={copied ? t("copied") : t("title")}
    >
      {copied ? <CheckCheck className="h-4 w-4 text-ok" /> : <Copy className="h-4 w-4" />}
    </button>
  );
}

// ─── Toggle switch ─────────────────────────────────────────────────────────────

function Toggle({
  checked,
  onChange,
  label,
  description,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  description?: string;
}) {
  return (
    <div className="flex items-center justify-between py-3">
      <div>
        <p className="text-sm font-medium text-fg">{label}</p>
        {description && <p className="mt-0.5 text-xs text-fg-muted">{description}</p>}
      </div>
      <button
        type="button"
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-support" : "bg-line-strong"
        }`}
        role="switch"
        aria-checked={checked}
        aria-label={label}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full bg-white transition-transform ${
            checked ? "translate-x-[1.125rem]" : "translate-x-0.5"
          }`}
        />
      </button>
    </div>
  );
}

// ─── Profile section ──────────────────────────────────────────────────────────

function ProfileSection() {
  const t = useTranslations("Settings");
  const user = useUserStore(selectUser);
  const updateProfile = useUpdateUserProfile();
  const [displayName, setDisplayName] = useState(user?.displayName ?? user?.id ?? "");
  const [email, setEmail] = useState(user?.email ?? "");
  const [saved, setSaved] = useState(false);

  const handleSave = () => {
    setSaved(false);
    updateProfile.mutate(
      { displayName, email: email.trim() || null },
      {
        onSuccess: () => {
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        },
      },
    );
  };

  return (
    <section className={`${panel} p-6`}>
      <div>
        <h2 className="text-sm font-medium text-fg">{t("profile.title")}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t("profile.description")}</p>
      </div>
      <div className="mt-5 space-y-4">
        <Input
          label={t("profile.displayName")}
          placeholder={t("profile.displayNamePlaceholder")}
          value={displayName}
          onChange={(e) => setDisplayName(e.target.value)}
          aria-required="true"
        />
        <Input
          label={t("profile.email")}
          type="email"
          placeholder={t("profile.emailPlaceholder")}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          helperText={t("profile.emailHelper")}
        />

        <Button
          variant="primary"
          onClick={handleSave}
          disabled={updateProfile.isPending}
          aria-busy={updateProfile.isPending}
          className="w-full sm:w-auto"
        >
          {updateProfile.isPending
            ? t("common.saving")
            : saved
              ? t("common.saved")
              : t("profile.save")}
        </Button>
      </div>
    </section>
  );
}

// ─── Wallet section ───────────────────────────────────────────────────────────

function WalletSection() {
  const t = useTranslations("Settings.wallet");
  const address = useWalletStore(selectWalletAddress);
  const network = useWalletStore(selectWalletNetwork);
  // Same full cleanup as the header button (service workers, caches, wallet storage).
  const { disconnectWallet } = useWallet();
  const { logout } = useLogout();

  return (
    <section className={`${panel} p-6`}>
      <div>
        <h2 className="text-sm font-medium text-fg">{t("title")}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
      </div>
      <div className="mt-5 space-y-6">
        {address ? (
          <>
            <div>
              <p className="text-xs text-fg-muted">{t("connectedAddress")}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="break-all font-mono text-sm text-fg">{address}</span>
                <CopyButton value={address} />
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-fg-muted">{t("network")}</p>
                <p className="mt-1 text-sm text-fg">{network?.name ?? t("unknownNetwork")}</p>
              </div>
              <span
                className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                  network?.isSupported ? "text-ok" : "text-warning"
                }`}
              >
                <span className="h-1.5 w-1.5 rounded-full bg-current" />
                {network?.isSupported ? t("supported") : t("unsupported")}
              </span>
            </div>

            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <button type="button" onClick={() => disconnectWallet()} className={quietButton}>
                {t("disconnect")}
              </button>
              <button
                type="button"
                onClick={() => logout()}
                className={`${quietButton} text-danger`}
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                {t("signOut")}
              </button>
            </div>
          </>
        ) : (
          <div>
            <p className="text-sm text-fg-muted">{t("notConnected")}</p>
            <ConnectWalletButton className="mt-4 w-full sm:w-auto" />
          </div>
        )}
      </div>
    </section>
  );
}

// ─── Notifications section ────────────────────────────────────────────────────

function NotificationsSection() {
  const t = useTranslations("Settings");
  const { data, isLoading, error } = useNotificationPreferences();
  const updateNotificationPreferences = useUpdateNotificationPreferences();
  const [prefs, setPrefs] = useState<NotificationPrefs>({
    loanApproved: true,
    repaymentDue: true,
    repaymentConfirmed: true,
    cashPickupReady: true,
    cashPickupRedeemed: true,
    loanDefaulted: true,
    scoreChanged: false,
    email: false,
    sms: false,
    inApp: true,
    phone: "",
  });
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [phoneError, setPhoneError] = useState<string | null>(null);

  useEffect(() => {
    if (!data) return;

    // Sync server-fetched preferences into local editable form state once the
    // query resolves. This is the intended pattern here, not a render-loop.
    const overrides = data.perTypeOverrides ?? {};
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPrefs((current) => ({
      ...current,
      email: data.emailEnabled,
      sms: data.smsEnabled,
      inApp: data.inAppEnabled ?? current.inApp,
      phone: data.phone ?? "",
      loanApproved: overrides.loan_approved ?? current.loanApproved,
      repaymentDue: overrides.repayment_due ?? current.repaymentDue,
      repaymentConfirmed: overrides.repayment_confirmed ?? current.repaymentConfirmed,
      cashPickupReady: overrides.cash_pickup_ready ?? current.cashPickupReady,
      cashPickupRedeemed: overrides.cash_pickup_redeemed ?? current.cashPickupRedeemed,
      loanDefaulted: overrides.loan_defaulted ?? current.loanDefaulted,
      scoreChanged: overrides.score_changed ?? current.scoreChanged,
    }));
    // Reset save feedback when fresh server preferences replace the editable form state.
    setSaveError(null);
    // Reset save confirmation when fresh server preferences replace the editable form state.
    setSaved(false);
  }, [data]);

  const toggle = (key: keyof NotificationPrefs) => setPrefs((p) => ({ ...p, [key]: !p[key] }));

  const perTypeOverrides = {
    loan_approved: prefs.loanApproved,
    repayment_due: prefs.repaymentDue,
    repayment_confirmed: prefs.repaymentConfirmed,
    cash_pickup_ready: prefs.cashPickupReady,
    cash_pickup_redeemed: prefs.cashPickupRedeemed,
    loan_defaulted: prefs.loanDefaulted,
    score_changed: prefs.scoreChanged,
  };

  const handleSave = () => {
    setSaveError(null);
    setPhoneError(null);

    const phone = prefs.phone.trim();

    if (prefs.sms) {
      if (!phone) {
        setPhoneError(t("notifications.phoneRequired"));
        return;
      }

      // Basic international phone validation
      const phoneRegex = /^\+?[1-9]\d{7,14}$/;

      if (!phoneRegex.test(phone)) {
        setPhoneError(t("notifications.phoneInvalid"));
        return;
      }
    }

    updateNotificationPreferences.mutate(
      {
        emailEnabled: prefs.email,
        smsEnabled: prefs.sms,
        phone: phone || null,
        inAppEnabled: prefs.inApp,
        perTypeOverrides,
      },
      {
        onSuccess: () => {
          setSaved(true);
          setTimeout(() => setSaved(false), 2000);
        },
        onError: (error) => {
          setSaveError(error.message);
        },
      },
    );
  };

  return (
    <section className={`${panel} p-6`}>
      <div>
        <h2 className="text-sm font-medium text-fg">{t("notifications.title")}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t("notifications.description")}</p>
      </div>
      <div className="mt-5 space-y-4">
        <div className="space-y-2">
          <h3 className="text-xs text-fg-muted">{t("notifications.delivery")}</h3>
          <div className="divide-y divide-line">
            <Toggle
              checked={prefs.inApp}
              onChange={() => toggle("inApp")}
              label={t("notifications.inApp")}
              description={t("notifications.inAppDescription")}
            />
            <Toggle
              checked={prefs.email}
              onChange={() => toggle("email")}
              label={t("notifications.email")}
              description={t("notifications.emailDescription")}
            />
            <Toggle
              checked={prefs.sms}
              onChange={() => {
                setPhoneError(null);
                toggle("sms");
              }}
              label={t("notifications.sms")}
              description={t("notifications.smsDescription")}
            />
          </div>
          <Input
            label={t("notifications.phone")}
            placeholder="+14155552671"
            value={prefs.phone}
            onChange={(e) => {
              setPhoneError(null);
              setPrefs((p) => ({ ...p, phone: e.target.value }));
            }}
            helperText={
              prefs.sms ? t("notifications.phoneRequired") : t("notifications.phoneOptional")
            }
          />
          {phoneError && <p className="mt-1 text-sm text-danger">{phoneError}</p>}
        </div>

        <div className="space-y-2">
          <h3 className="pt-4 text-xs text-fg-muted">{t("notifications.events")}</h3>
          <div className="divide-y divide-line">
            <Toggle
              checked={prefs.loanApproved}
              onChange={() => toggle("loanApproved")}
              label={t("notifications.loanApproved")}
              description={t("notifications.loanApprovedDescription")}
            />
            <Toggle
              checked={prefs.repaymentDue}
              onChange={() => toggle("repaymentDue")}
              label={t("notifications.repaymentDue")}
              description={t("notifications.repaymentDueDescription")}
            />
            <Toggle
              checked={prefs.repaymentConfirmed}
              onChange={() => toggle("repaymentConfirmed")}
              label={t("notifications.repaymentConfirmed")}
              description={t("notifications.repaymentConfirmedDescription")}
            />
            <Toggle
              checked={prefs.cashPickupReady}
              onChange={() => toggle("cashPickupReady")}
              label={t("notifications.cashPickupReady")}
              description={t("notifications.cashPickupReadyDescription")}
            />
            <Toggle
              checked={prefs.cashPickupRedeemed}
              onChange={() => toggle("cashPickupRedeemed")}
              label={t("notifications.cashPickupRedeemed")}
              description={t("notifications.cashPickupRedeemedDescription")}
            />
            <Toggle
              checked={prefs.loanDefaulted}
              onChange={() => toggle("loanDefaulted")}
              label={t("notifications.loanDefaulted")}
              description={t("notifications.loanDefaultedDescription")}
            />
            <Toggle
              checked={prefs.scoreChanged}
              onChange={() => toggle("scoreChanged")}
              label={t("notifications.scoreChanged")}
              description={t("notifications.scoreChangedDescription")}
            />
          </div>
        </div>

        {error && <p className="text-sm text-danger">{t("notifications.loadError")}</p>}
        {saveError && <p className="text-sm text-danger">{saveError}</p>}
        <Button
          variant="primary"
          onClick={handleSave}
          disabled={updateNotificationPreferences.isPending || isLoading}
          className="w-full sm:w-auto"
        >
          {updateNotificationPreferences.isPending
            ? t("common.saving")
            : saved
              ? t("common.saved")
              : t("notifications.save")}
        </Button>
      </div>
    </section>
  );
}

// ─── Security section ─────────────────────────────────────────────────────────

function SecuritySection() {
  const t = useTranslations("Settings.security");
  const user = useUserStore(selectUser);

  return (
    <section className={`${panel} p-6`}>
      <div>
        <h2 className="text-sm font-medium text-fg">{t("title")}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
      </div>
      <div className="mt-5 space-y-6">
        <div>
          <h3 className="text-xs text-fg-muted">{t("activeSession")}</h3>
          <dl className="mt-2 divide-y divide-line text-sm">
            <div className="flex justify-between py-2.5">
              <dt className="text-fg-muted">{t("started")}</dt>
              <dd className="text-fg">
                {user?.sessionStartedAt ? new Date(user.sessionStartedAt).toLocaleString() : "—"}
              </dd>
            </div>
            <div className="flex justify-between py-2.5">
              <dt className="text-fg-muted">{t("kycStatus")}</dt>
              <dd className={user?.kycVerified ? "text-ok" : "text-warning"}>
                {user?.kycVerified ? t("verified") : t("notVerified")}
              </dd>
            </div>
          </dl>
        </div>
      </div>
    </section>
  );
}

// ─── Display section ──────────────────────────────────────────────────────────

function DisplaySection() {
  const t = useTranslations("Settings");

  const theme = useThemeStore((s) => s.theme);
  const hydrated = useThemeStore((s) => s.hydrated);
  const initializeTheme = useThemeStore((s) => s.initializeTheme);
  const setTheme = useThemeStore((s) => s.setTheme);

  // Ensure client store is initialised
  useEffect(() => {
    if (!hydrated) initializeTheme();
  }, [hydrated, initializeTheme]);

  return (
    <section className={`${panel} p-6`}>
      <div>
        <h2 className="text-sm font-medium text-fg">{t("display.title")}</h2>
        <p className="mt-1 text-sm text-fg-muted">{t("display.description")}</p>
      </div>
      <div className="mt-5 space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-sm font-medium text-fg">{t("display.theme")}</p>
            <p className="mt-0.5 text-xs text-fg-muted">{t("display.themeHelper")}</p>
          </div>
          <div className="inline-flex items-center gap-1 rounded-lg border border-line p-0.5">
            {(["light", "dark", "system"] as const).map((opt) => {
              const active = theme === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setTheme(opt)}
                  className={`h-7 rounded-md px-3 text-sm transition-colors ${
                    active ? "bg-subtle font-medium text-fg" : "text-fg-muted hover:text-fg"
                  }`}
                >
                  {t(`display.themes.${opt}`)}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function SettingsPage() {
  const t = useTranslations("Settings");
  const [activeSection, setActiveSection] = useState<SectionId>("profile");

  const activateSection = (id: SectionId) => {
    setActiveSection(id);
    requestAnimationFrame(() => {
      document.getElementById(settingsTabId(id))?.focus();
    });
  };

  const handleTabKeyDown = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = (index + 1) % SECTIONS.length;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = (index - 1 + SECTIONS.length) % SECTIONS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = SECTIONS.length - 1;
    }

    if (nextIndex === null) return;

    event.preventDefault();
    activateSection(SECTIONS[nextIndex].id);
  };

  const renderSection = () => {
    switch (activeSection) {
      case "profile":
        return <ProfileSection />;
      case "wallet":
        return <WalletSection />;
      case "notifications":
        return <NotificationsSection />;
      case "security":
        return <SecuritySection />;
      case "display":
        return <DisplaySection />;
      case "gamification":
        return <GamificationSettings />;
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <header>
        <h1 className="font-display text-2xl font-medium text-fg">{t("title")}</h1>
        <p className="mt-1 text-sm text-fg-muted">{t("description")}</p>
      </header>

      <div className="flex flex-col gap-6 lg:flex-row">
        {/* Side nav */}
        <nav aria-label={t("sectionsLabel")} className="lg:w-52 flex-shrink-0">
          <ul
            role="tablist"
            aria-orientation="vertical"
            className="flex flex-row lg:flex-col gap-1 overflow-x-auto lg:overflow-x-visible pb-2 lg:pb-0"
          >
            {SECTIONS.map(({ id, icon: Icon }, index) => {
              const isActive = activeSection === id;

              return (
                <li key={id} role="presentation">
                  <button
                    type="button"
                    role="tab"
                    id={settingsTabId(id)}
                    aria-selected={isActive}
                    aria-controls={settingsPanelId(id)}
                    tabIndex={isActive ? 0 : -1}
                    onClick={() => activateSection(id)}
                    onKeyDown={(event) => handleTabKeyDown(event, index)}
                    className={`flex w-full items-center gap-2.5 whitespace-nowrap rounded-lg px-3 py-2 text-sm transition-colors ${
                      isActive
                        ? "bg-subtle font-medium text-fg"
                        : "text-fg-muted hover:bg-subtle hover:text-fg"
                    }`}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" aria-hidden="true" />
                    {t(`sections.${id}`)}
                  </button>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* Content */}
        <div
          role="tabpanel"
          id={settingsPanelId(activeSection)}
          aria-labelledby={settingsTabId(activeSection)}
          tabIndex={0}
          className="flex-1 min-w-0"
        >
          {renderSection()}
        </div>
      </div>
    </div>
  );
}
