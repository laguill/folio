import { useTranslation } from "react-i18next";
import type { AvailableUpdate } from "../folio";
import { HoverBorderGradient } from "./ui/hover-border-gradient";

type UpdateCardProps = {
  update: AvailableUpdate;
  busy: boolean;
  progress: number | null;
  onInstall: () => void;
  onDismiss: () => void;
};

export function UpdateCard({ update, busy, progress, onInstall, onDismiss }: UpdateCardProps) {
  const { t } = useTranslation();

  return (
    <aside className="update-card" aria-label={t("update.available")}>
      <div>
        <p className="update-card__title">{t("update.title", { version: update.version })}</p>
        {update.notes && <p className="update-card__notes">{update.notes}</p>}
      </div>
      {progress !== null && (
        <progress
          className="update-card__progress"
          aria-label={t("update.progress")}
          max={100}
          value={progress}
        />
      )}
      {update.managedBy === "flatpak" ? (
        <div className="update-card__flatpak">
          <p>{t("update.flatpakHint")}</p>
          <code>flatpak update --user com.laguill.folio</code>
        </div>
      ) : (
        <div className="update-card__actions">
          <HoverBorderGradient
            containerClassName="primary-action"
            className="primary-action__label"
            onClick={onInstall}
            disabled={busy}
          >
            {busy ? t("update.installing") : t("update.install")}
          </HoverBorderGradient>
          <button type="button" onClick={onDismiss} disabled={busy}>
            {t("update.later")}
          </button>
        </div>
      )}
      {update.managedBy === "flatpak" && (
        <button type="button" onClick={onDismiss}>
          {t("update.later")}
        </button>
      )}
    </aside>
  );
}
