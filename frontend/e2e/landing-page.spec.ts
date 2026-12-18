import { test, expect } from "@playwright/test";

test.describe("Landing Page", () => {
  test("should load the landing page successfully", async ({ page }) => {
    await page.goto("/en");
    await expect(page).toHaveTitle(/dukapay/i);
    await expect(page.getByRole("heading", { name: /Dashboard/i })).toBeVisible();
  });

  test("should display wallet connection prompt when disconnected", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.clear());
    await page.goto("/en");

    // Disconnected visitors get the landing page (redesign replaced the old
    // "Wallet Not Connected" dashboard card).
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Turn your shop into a bank branch",
      }),
    ).toBeVisible();
    await expect(page.getByRole("button", { name: /Connect Wallet/i }).first()).toBeVisible();
  });

  test("serves the landing page at / without redirecting to /en", async ({ page }) => {
    await page.addInitScript(() => window.localStorage.clear());
    const response = await page.goto("/");
    expect(response?.request().redirectedFrom()).toBeNull();
    expect(new URL(page.url()).pathname).toBe("/");
    await expect(
      page.getByRole("heading", {
        level: 1,
        name: "Turn your shop into a bank branch",
      }),
    ).toBeVisible();
  });

  test("should show localized help text for new visitors", async ({ page }) => {
    await page.goto("/en");
    await expect(
      page.getByText(
        "Handle cash, pay out remittances and borrow working capital, without asking anyone to trust your private books.",
      ),
    ).toBeVisible();
  });

  test("rolls the hero shutter up as the visitor scrolls", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 860 });
    await page.addInitScript(() => window.localStorage.clear());
    await page.goto("/en");
    const shutter = page.getByTestId("hero-shutter");

    await page.evaluate(() => window.scrollTo(0, 1900));

    // Fully up: its bottom edge has cleared the top of the shop's opening.
    await expect
      .poll(() =>
        shutter.evaluate(
          (el) =>
            el.getBoundingClientRect().bottom <= el.parentElement!.getBoundingClientRect().top,
        ),
      )
      .toBe(true);
  });

  test("brings the hero back when keyboard focus returns to it", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 860 });
    await page.addInitScript(() => window.localStorage.clear());
    await page.goto("/en");

    // On browsers supporting view() timelines, the next section has slid over
    // the pinned hero by here; elsewhere the hero stays static above it.
    await page.evaluate(() => window.scrollTo(0, 2900));
    await page.getByRole("link", { name: "Read the code" }).focus();
    await page.keyboard.press("Shift+Tab");

    // In every browser, the focused hero link must be inside the viewport and
    // not covered by another element.
    await expect
      .poll(() =>
        page.evaluate(() => {
          const el = document.activeElement;
          if (!(el instanceof HTMLElement)) {
            return { inViewport: false, uncovered: false };
          }
          const rect = el.getBoundingClientRect();
          const inViewport =
            rect.width > 0 &&
            rect.height > 0 &&
            rect.top >= 0 &&
            rect.left >= 0 &&
            rect.bottom <= window.innerHeight &&
            rect.right <= window.innerWidth;
          const hit = document.elementFromPoint(
            rect.left + rect.width / 2,
            rect.top + rect.height / 2,
          );
          const uncovered = hit !== null && (hit === el || el.contains(hit));
          return { inViewport, uncovered };
        }),
      )
      .toEqual({ inViewport: true, uncovered: true });

    // Where CSS view timelines pin the hero, focus must also scroll back to it.
    const heroIsPinned = await page.evaluate(() =>
      CSS.supports("animation-timeline", "view()"),
    );
    if (heroIsPinned) {
      await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(100);
    }
  });
});
