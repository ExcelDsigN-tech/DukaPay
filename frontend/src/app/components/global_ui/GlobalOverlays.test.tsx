import { act, render, screen } from "@testing-library/react";
import { useToastStore } from "../../stores/useToastStore";

// Stand-ins for the lazy overlays: each dynamic() call becomes a component with a test id.
jest.mock("next/dynamic", () => {
  let calls = 0;
  return () => {
    const name = ["toaster", "level-up", "xp-gain"][calls++ % 3];
    return function Overlay() {
      return <div data-testid={name} />;
    };
  };
});

import { GlobalOverlays } from "./GlobalOverlays";

describe("GlobalOverlays", () => {
  afterEach(() => act(() => useToastStore.getState().clearToasts()));

  it("mounts nothing until there is something to show, then keeps the toaster mounted", () => {
    render(<GlobalOverlays />);
    expect(screen.queryByTestId("toaster")).toBeNull();
    expect(screen.queryByTestId("level-up")).toBeNull();
    expect(screen.queryByTestId("xp-gain")).toBeNull();

    act(() => {
      useToastStore.setState({ toasts: [{ id: "t1" } as never] });
    });
    expect(screen.getByTestId("toaster")).toBeInTheDocument();

    act(() => {
      useToastStore.setState({ toasts: [] });
    });
    expect(screen.getByTestId("toaster")).toBeInTheDocument();
  });
});
