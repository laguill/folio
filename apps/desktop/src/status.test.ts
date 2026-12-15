import { describe, expect, it } from "vitest";
import { i18n } from "./i18n";
import { renderStatus } from "./status";

describe("renderStatus", () => {
  it("retranslates key, plural and shape statuses", async () => {
    const t = i18n.t;
    const opened = { kind: "key", key: "status.opened", values: { count: 2 } } as const;
    const shape = { kind: "shape", shape: "square" } as const;

    await i18n.changeLanguage("en");
    expect(renderStatus(opened, t)).toBe("Opened 2 strokes.");
    expect(renderStatus(shape, t)).toBe("Square recognised.");

    await i18n.changeLanguage("fr");
    expect(renderStatus(opened, t)).toBe("Ouverture : 2 traits.");
    expect(renderStatus(shape, t)).toBe("Forme reconnue : Carré.");
  });

  it("keeps raw diagnostics verbatim", () => {
    const t = i18n.t;
    expect(renderStatus({ kind: "raw", text: "disk full" }, t)).toBe("disk full");
  });
});
