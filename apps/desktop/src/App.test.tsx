import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "./App";

const paperState = vi.hoisted(() => ({ instances: 0 }));

vi.mock("./paper", () => ({
  Paper: class {
    constructor() {
      paperState.instances += 1;
    }
    toPage() {
      return {};
    }
    setPage() {}
    setColor() {}
    setPaperStyle() {}
    setPageSize() {}
    setPressureSettings() {}
    setShapeMode() {}
    setShape() {}
    setTool() {}
    setBindings() {}
    clearStylusButtons() {}
    setFolder() {}
    destroy() {}
  },
}));

afterEach(cleanup);

describe("App", () => {
  it("shows the ink page and keeps persistence behind the desktop shell", () => {
    render(<App />);
    expect(screen.getByLabelText("Ink page")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Page menu" }));
    expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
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

    fireEvent.click(screen.getByRole("button", { name: "Colour" }));
    const red = screen.getByRole("button", { name: "Red" });
    fireEvent.click(red);
    fireEvent.click(screen.getByRole("button", { name: "Colour" }));
    expect(screen.getByRole("button", { name: "Red" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByLabelText("Custom ink colour")).toHaveValue("#dc2626");

    fireEvent.click(screen.getByRole("button", { name: "Page menu" }));
    const toggle = screen.getByRole("button", { name: "Shapes: off" });
    const shape = screen.getByRole("combobox", { name: "Shape" });
    expect(shape).toBeEnabled();
    fireEvent.click(toggle);
    expect(screen.getByRole("button", { name: "Shapes: on" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(shape).toBeEnabled();
    fireEvent.change(shape, { target: { value: "arrow" } });
    expect(shape).toHaveValue("arrow");
  });

  it("persists the pressure profile and curve", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Page menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Settings" }));
    const profile = screen.getByRole("combobox", { name: "Pressure" });
    const curve = screen.getByRole("combobox", { name: "Pressure curve" });
    expect(profile).toHaveValue("balanced");
    expect(curve).toHaveValue("exponential");

    fireEvent.change(profile, { target: { value: "firm" } });
    fireEvent.change(curve, { target: { value: "logarithmic" } });

    expect(localStorage.getItem("folio.pressure.settings")).toBe(
      JSON.stringify({ profile: "firm", curve: "logarithmic" }),
    );
  });

  it("switches to French, persists the locale and keeps the same canvas", async () => {
    const instances = paperState.instances;
    render(<App />);
    const canvas = screen.getByLabelText("Ink page");
    fireEvent.click(screen.getByRole("button", { name: "Page menu" }));
    expect(paperState.instances).toBe(instances + 1);

    fireEvent.change(screen.getByRole("combobox", { name: "Language" }), {
      target: { value: "fr" },
    });

    expect(await screen.findByRole("button", { name: "Enregistrer" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Ouvrir" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Annoter l’écran" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Mises à jour" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent(
      "L’enregistrement et la réouverture nécessitent l’application de bureau.",
    );
    expect(screen.getByLabelText("Page d’encre")).toBe(canvas);
    expect(paperState.instances).toBe(instances + 1);
    expect(localStorage.getItem("folio.locale")).toBe("fr");
  });

  it("lists tablet buttons, saves assignments and resets to defaults", () => {
    render(<App />);
    fireEvent.click(screen.getByRole("button", { name: "Page menu" }));
    fireEvent.click(screen.getByRole("button", { name: "Tablet and stylus" }));

    const key1 = screen.getByRole("combobox", { name: "Tablet key 1" });
    expect(key1).toHaveValue("undo");
    fireEvent.change(key1, { target: { value: "eraser" } });
    expect(key1).toHaveValue("eraser");
    expect(JSON.parse(localStorage.getItem("folio.tablet.buttons") ?? "{}")).toMatchObject({
      "0x100": "eraser",
    });
    expect(screen.getByRole("combobox", { name: "Stylus button 1" })).toHaveValue("eraseHold");
    expect(screen.getByRole("combobox", { name: "Tablet key 8" })).toHaveValue("annotate");

    fireEvent.click(screen.getByRole("button", { name: "Reset defaults" }));
    expect(key1).toHaveValue("undo");
  });

  it("restores the saved locale on the next launch", async () => {
    localStorage.setItem("folio.locale", "fr");
    render(<App />);
    fireEvent.click(await screen.findByRole("button", { name: "Menu de la page" }));

    expect(await screen.findByRole("button", { name: "Enregistrer" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Langue" })).toHaveValue("fr");
  });
});
