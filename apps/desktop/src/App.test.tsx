import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { App } from "./App";

vi.mock("./paper", () => ({
  Paper: class {
    toPage() {
      return {};
    }
    setPage() {}
    destroy() {}
  },
}));

describe("App", () => {
  it("shows the ink page and keeps persistence behind the desktop shell", () => {
    render(<App />);
    expect(screen.getByLabelText("Ink page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saving and reopening need the desktop app.",
    );
  });
});
