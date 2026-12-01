import { test, expect } from "@playwright/test";
import { MOCK_ADDRESS, seedConnectedWallet } from "./helpers/session";
import { mockFreighter } from "./helpers/freighter";

// A hard load must not bounce a signed-in admin: the guard has to wait for the
// persisted session before deciding to redirect.
test("admin can hard-load the disputes queue", async ({ page }) => {
  await page.addInitScript(() => {
    window.localStorage.setItem(
      "dukapay-user",
      JSON.stringify({
        state: {
          isAuthenticated: true,
          user: {
            id: "admin",
            email: "admin@example.com",
            walletAddress: "GADMIN",
            role: "admin",
            kycVerified: true,
          },
        },
        version: 0,
      }),
    );
  });

  // A connected wallet with Freighter renders the app shell, as for a real admin.
  await seedConnectedWallet(page);
  await mockFreighter(page, MOCK_ADDRESS);

  // Answer every backend call here, so a local API (which would reject the
  // fake session with 401 and sign the user out) never sees them. /auth/verify
  // fails, as it does when the backend is down: that is when the old guard
  // redirected, because its first effect ran before the saved session loaded.
  await page.route(
    (url) => url.port !== "3000",
    async (route) => {
      const path = new URL(route.request().url()).pathname;
      const body = path.endsWith("/admin/disputes")
        ? [
            {
              id: "d-1",
              loanId: 42,
              borrower: "GBORROWER",
              reason: "Repayment was recorded late",
              status: "open",
              createdAt: new Date().toISOString(),
            },
          ]
        : undefined;
      await route.fulfill({
        status: body ? 200 : 404,
        contentType: "application/json",
        body: JSON.stringify(body ?? { message: "not mocked" }),
      });
    },
  );

  await page.goto("/en/admin/disputes");
  // Let the session settle first: the old guard redirected after the first paint.
  await page.waitForLoadState("networkidle");
  await expect(page).toHaveURL(/\/en\/admin\/disputes$/);
  await expect(page.getByRole("heading", { name: "Disputes", level: 1 })).toBeVisible();
  await expect(page.getByText("#42")).toBeVisible();
});
