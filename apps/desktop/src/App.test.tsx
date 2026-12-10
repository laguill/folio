import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { App } from "./App";

describe("App", () => {
  it("renders the walking skeleton", () => {
    render(<App />);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(
      "Handwriting that lands in your vault.",
    );
    expect(screen.getByText("Rust, folio-core")).toBeInTheDocument();
  });
});
