import React from "react";
import { screen, fireEvent, within, act } from "@testing-library/react";
import { renderWithIntl } from "../../../test-utils/intl";
import en from "../../../../messages/en.json";
import { LandingPage } from "./LandingPage";
import { ConnectIntent } from "./ConnectIntent";

const L = en.Landing;

// The animated diagram and the theme switch have their own concerns;
// this suite covers the landing copy, the nav menus and the calls to action.
jest.mock("./HeroNetwork", () => ({ HeroNetwork: () => null }));
jest.mock("../ui/ThemeToggle", () => ({ ThemeToggle: () => null }));

const onConnect = jest.fn();

describe("LandingPage", () => {
  beforeEach(() => {
    onConnect.mockClear();
  });

  const renderPage = () =>
    renderWithIntl(
      <ConnectIntent.Provider value={onConnect}>
        <LandingPage />
      </ConnectIntent.Provider>,
    );

  it("renders the hero with headline, tagline and network status", () => {
    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "Turn your shop into a bank branch" }),
    ).toBeInTheDocument();
    expect(screen.getByText(L.hero.tagline)).toBeInTheDocument();
    expect(screen.getAllByText(L.hero.status).length).toBeGreaterThan(0);
  });

  it("opens a nav menu on hover with a description and real app links", () => {
    renderPage();
    const nav = screen.getByRole("navigation", { name: L.nav.label });
    const borrow = within(nav).getByRole("button", { name: L.nav.borrow });

    expect(borrow).toHaveAttribute("aria-expanded", "false");
    fireEvent.mouseEnter(borrow.parentElement!);

    expect(borrow).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByText(L.nav.borrowDesc)).toBeVisible();
    expect(within(nav).getByRole("link", { name: L.nav.borrowRequest })).toHaveAttribute(
      "href",
      "/en/request-loan",
    );
    expect(within(nav).getByRole("link", { name: L.nav.borrowLoans })).toHaveAttribute(
      "href",
      "/en/loans",
    );
  });

  it("toggles a nav menu on click and closes it with Escape", () => {
    renderPage();
    const nav = screen.getByRole("navigation", { name: L.nav.label });
    const lend = within(nav).getByRole("button", { name: L.nav.lend });

    fireEvent.click(lend);
    expect(lend).toHaveAttribute("aria-expanded", "true");
    expect(within(nav).getByRole("link", { name: L.nav.lendLiquidations })).toHaveAttribute(
      "href",
      "/en/liquidations",
    );

    act(() => {
      fireEvent.keyDown(document, { key: "Escape" });
    });
    expect(lend).toHaveAttribute("aria-expanded", "false");
  });

  it("points every nav menu at pages that exist", () => {
    renderPage();
    const nav = screen.getByRole("navigation", { name: L.nav.label });
    const hrefs = Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href"));

    expect(hrefs).toEqual([
      "/en/request-loan",
      "/en/loans",
      "/en/send-remittance",
      "/en/remittances",
      "/en/wallet",
      "/en/lend",
      "/en/liquidations",
      "/en/analytics",
      "/en/kingdom",
    ]);
  });

  it("opens a phone menu with the same links as the nav, and closes it", () => {
    // jsdom has no modal dialogs, so stand in for the browser's open and close.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
    };
    renderPage();
    const dialog = document.querySelector("dialog")!;

    fireEvent.click(screen.getByRole("button", { name: L.nav.openMenu }));
    expect(dialog.open).toBe(true);
    const hrefs = Array.from(dialog.querySelectorAll("a")).map((a) => a.getAttribute("href"));
    const nav = screen.getByRole("navigation", { name: L.nav.label });
    expect(hrefs).toEqual(Array.from(nav.querySelectorAll("a")).map((a) => a.getAttribute("href")));

    fireEvent.click(within(dialog).getByRole("button", { name: L.nav.closeMenu, hidden: true }));
    expect(dialog.open).toBe(false);
  });

  it("starts the phone menu groups closed and opens one on tap", () => {
    renderPage();
    const dialog = document.querySelector("dialog")!;
    const groups = Array.from(dialog.querySelectorAll("details"));

    expect(groups).toHaveLength(4);
    expect(groups.every((group) => !group.open)).toBe(true);
    fireEvent.click(within(dialog).getByText(L.nav.send, { selector: "span" }));
    expect(groups.map((group) => group.open)).toEqual([false, true, false, false]);
  });

  it("opens the phone menu groups whose headers scroll fully into view", () => {
    renderPage();
    const dialog = document.querySelector("dialog")!;
    const groups = Array.from(dialog.querySelectorAll("details"));
    Object.defineProperty(dialog, "clientHeight", { value: 800 });
    dialog.getBoundingClientRect = () => ({ top: 0 }) as DOMRect;
    // Borrow has scrolled past, Send and Lend are in view, Kingdom's header is cut off.
    [-200, 50, 400, 760].forEach((top, i) => {
      groups[i].getBoundingClientRect = () => ({ top }) as DOMRect;
    });

    dialog.scrollTop = 120;
    fireEvent.scroll(dialog);
    expect(groups.map((group) => group.open)).toEqual([false, true, true, false]);

    // Scrolling back up opens nothing.
    groups[3].getBoundingClientRect = () => ({ top: 100 }) as DOMRect;
    dialog.scrollTop = 60;
    fireEvent.scroll(dialog);
    expect(groups[3].open).toBe(false);
  });

  it("connects the wallet from the header, the hero and the closing band", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: L.nav.connect }));
    // The hero and the closing band share one label, so there must be two of them.
    const ctas = screen.getAllByRole("button", { name: L.hero.cta });
    expect(L.gates.cta).toBe(L.hero.cta);
    expect(ctas).toHaveLength(2);
    ctas.forEach((cta) => fireEvent.click(cta));

    expect(onConnect).toHaveBeenCalledTimes(3);
  });

  it("points How it works at the steps section", () => {
    renderPage();

    expect(screen.getByRole("link", { name: L.hero.howItWorks })).toHaveAttribute(
      "href",
      "#how-it-works",
    );
    const target = document.getElementById("how-it-works")!;
    expect(within(target).getByRole("heading", { name: L.steps.title })).toBeInTheDocument();
    expect(within(target).getAllByRole("listitem")).toHaveLength(4);
  });

  it("renders every section in order, from the problem to the closing call", () => {
    renderPage();

    expect(screen.getAllByRole("heading", { level: 2 }).map((h) => h.textContent)).toEqual([
      L.problem.title,
      L.features.title,
      L.trust.title,
      L.costs.title,
      L.steps.title,
      L.faq.title,
      L.partners.title,
      L.gates.title,
    ]);
    expect(screen.getByRole("link", { name: L.proof.link })).toHaveAttribute(
      "href",
      "https://github.com/ExcelDsigN-tech/dukapay",
    );
    expect(screen.getByRole("link", { name: L.features.loanLink })).toHaveAttribute(
      "href",
      "/en/request-loan",
    );
    expect(screen.getByRole("link", { name: L.features.agentLink })).toHaveAttribute(
      "href",
      "/en/agent/dashboard",
    );
  });

  it("labels product previews as samples and keeps their fake buttons out of the tab order", () => {
    renderPage();

    for (const label of [L.features.previewLabel, L.trust.previewLabel]) {
      const preview = screen.getByRole("img", { name: label });
      expect(within(preview).queryAllByRole("button")).toHaveLength(0);
    }
    expect(screen.getAllByText(/Sample values\./)).toHaveLength(2);
  });

  it("answers the common questions", () => {
    renderPage();

    const { q1, a1, q2, a2, q3, a3, q4, a4 } = L.faq;
    for (const text of [q1, a1, q2, a2, q3, a3, q4, a4]) {
      expect(screen.getByText(text)).toBeInTheDocument();
    }
  });

  it("credits Stellar with its trademark notice and links partners to the repo", () => {
    renderPage();

    expect(screen.getAllByRole("img", { name: "Stellar" })[0]).toHaveAttribute(
      "src",
      "/partners/stellar-black.webp",
    );
    expect(within(screen.getByRole("contentinfo")).getByText(L.footer.stellarNotice)).toBeVisible();
    expect(screen.getByRole("link", { name: L.partners.contact })).toHaveAttribute(
      "href",
      "https://github.com/ExcelDsigN-tech/dukapay/issues",
    );
  });

  it("shows no audit claims or Telegram link", () => {
    renderPage();

    expect(screen.queryByText(/audit/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/telegram/i)).not.toBeInTheDocument();
    expect(document.querySelector('a[href*="t.me"]')).toBeNull();
  });

  it("links the footer to the app and the GitHub repo", () => {
    renderPage();
    const footer = screen.getByRole("contentinfo");

    expect(within(footer).getByRole("link", { name: L.footer.github })).toHaveAttribute(
      "href",
      "https://github.com/ExcelDsigN-tech/dukapay",
    );
    expect(within(footer).getByRole("link", { name: L.nav.lend })).toHaveAttribute(
      "href",
      "/en/lend",
    );
    expect(within(footer).getByRole("link", { name: L.footer.solvency })).toHaveAttribute(
      "href",
      "/en/solvency",
    );
    expect(within(footer).getByText(L.footer.disclaimer)).toBeInTheDocument();
  });
});
