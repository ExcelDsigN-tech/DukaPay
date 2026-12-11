import React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { HeroAccent } from "./HeroAccent";

const setup = (motionAllowed = true) => {
  window.matchMedia = jest.fn().mockReturnValue({ matches: motionAllowed });
  render(
    <h1>
      <HeroAccent alternates={["cash point", "loan desk"]}>bank branch</HeroAccent>
    </h1>,
  );
};
const visible = () =>
  ["bank branch", "cash point", "loan desk"].filter((phrase) =>
    screen.getByText(phrase).className.includes("opacity-100"),
  );
const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

describe("HeroAccent", () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it("loops through the phrases", () => {
    setup();
    const seen = [visible()];
    for (let i = 0; i < 5; i++) {
      wait(2000);
      seen.push(visible());
    }
    expect(seen.flat()).toEqual([
      "bank branch",
      "cash point",
      "loan desk",
      "bank branch",
      "cash point",
      "loan desk",
    ]);
  });

  it("rests on the main phrase while scrolled, and loops again back at the top", () => {
    const scrollTo = (y: number) => {
      Object.defineProperty(window, "scrollY", { value: y, configurable: true });
      fireEvent.scroll(window);
    };
    setup();
    wait(2000);
    scrollTo(400);
    expect(visible()).toEqual(["bank branch"]);
    wait(10000);
    expect(visible()).toEqual(["bank branch"]);

    scrollTo(0);
    wait(2000);
    expect(visible()).toEqual(["cash point"]);
  });

  it("stays still when animations are turned off", () => {
    setup(false);
    wait(10000);
    expect(visible()).toEqual(["bank branch"]);
  });

  it("gives screen readers one stable headline", () => {
    setup();
    wait(2000);
    expect(screen.getByRole("heading", { name: "bank branch" })).toBeInTheDocument();
  });
});
