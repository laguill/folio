import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

afterEach(cleanup);

vi.mock("./paper", () => ({
  Paper: class {
    toPage() {
      return {};
    }
    setPage() {}
    setColor() {}
    setShapeMode() {}
    setShape() {}
    setFolder() {}
    destroy() {}
  },
}));

describe("App", () => {
  it("shows the ink page and keeps persistence behind the desktop shell", () => {
    render(<App />);
    expect(screen.getByLabelText("Ink page")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Folder…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Default folder…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Updates" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Annotate screen" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Saving and reopening need the desktop app.",
    );
  });

  it("selects an ink colour and enables the shape controls on demand", () => {
    render(<App />);

    const red = screen.getByRole("button", { name: "Red" });
    fireEvent.click(red);
    expect(red).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Custom ink colour")).toHaveValue("#dc2626");

    const toggle = screen.getByRole("button", { name: "Shapes: off" });
    const shape = screen.getByRole("combobox", { name: "Shape" });
    expect(shape).toBeDisabled();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Shapes: on" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(shape).toBeEnabled();
    fireEvent.change(shape, { target: { value: "arrow" } });
    expect(shape).toHaveValue("arrow");
  });
});
