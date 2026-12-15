import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { BackgroundBeams } from "./background-beams";
import { HoverBorderGradient } from "./hover-border-gradient";

afterEach(cleanup);

describe("Aceternity-derived components", () => {
  it("keeps the decorative beams hidden from assistive technology", () => {
    const { container } = render(<BackgroundBeams />);

    expect(container.querySelector(".beams")).toHaveAttribute("aria-hidden", "true");
    expect(container.querySelector("svg")).toBeInTheDocument();
  });

  it("renders a hover-border action as a regular button", () => {
    const onClick = vi.fn();
    render(
      <HoverBorderGradient onClick={onClick} containerClassName="primary-action">
        Save
      </HoverBorderGradient>,
    );

    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toHaveClass("hover-border", "primary-action");
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
