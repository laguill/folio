import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AvailableUpdate } from "../folio";
import { i18n } from "../i18n";
import { UpdateCard } from "./update-card";

afterEach(cleanup);

function available(): AvailableUpdate {
  return {
    version: "0.2.0",
    notes: "Signed automatic updates",
    install: vi.fn().mockResolvedValue(undefined),
  };
}

describe("UpdateCard", () => {
  it("shows the version, notes, progress and both choices", () => {
    const onInstall = vi.fn();
    const onDismiss = vi.fn();
    render(
      <UpdateCard
        update={available()}
        busy={false}
        progress={42}
        onInstall={onInstall}
        onDismiss={onDismiss}
      />,
    );

    expect(screen.getByText("Folio 0.2.0 is available")).toBeInTheDocument();
    expect(screen.getByText("Signed automatic updates")).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: "Update download progress" })).toHaveAttribute(
      "value",
      "42",
    );

    fireEvent.click(screen.getByRole("button", { name: "Install and restart" }));
    expect(onInstall).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByRole("button", { name: "Later" }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("shows the Flatpak update command without an install button", () => {
    render(
      <UpdateCard
        update={{ ...available(), managedBy: "flatpak" }}
        busy={false}
        progress={null}
        onInstall={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(
      screen.getByText(
        "This copy is installed with Flatpak. Update it from a terminal, then restart Folio:",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("flatpak update --user com.laguill.folio")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Install and restart" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Later" })).toBeInTheDocument();
  });

  it("localizes the card without changing the release notes", async () => {
    await i18n.changeLanguage("fr");
    render(
      <UpdateCard
        update={available()}
        busy={false}
        progress={42}
        onInstall={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByText("Folio 0.2.0 est disponible")).toBeInTheDocument();
    expect(screen.getByText("Signed automatic updates")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Installer et redémarrer" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Plus tard" })).toBeInTheDocument();
  });

  it("disables both choices while the installer runs", () => {
    render(
      <UpdateCard
        update={available()}
        busy={true}
        progress={100}
        onInstall={vi.fn()}
        onDismiss={vi.fn()}
      />,
    );

    expect(screen.getByRole("button", { name: "Installing…" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Later" })).toBeDisabled();
  });
});
