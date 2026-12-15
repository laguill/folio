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
  return (
    <aside className="update-card" aria-label="Update available">
      <div>
        <p className="update-card__title">Folio {update.version} is available</p>
        {update.notes && <p className="update-card__notes">{update.notes}</p>}
      </div>
      {progress !== null && (
        <progress
          className="update-card__progress"
          aria-label="Update download progress"
          max={100}
          value={progress}
        />
      )}
      <div className="update-card__actions">
        <HoverBorderGradient
          containerClassName="primary-action"
          className="primary-action__label"
          onClick={onInstall}
          disabled={busy}
        >
          {busy ? "Installing…" : "Install and restart"}
        </HoverBorderGradient>
        <button type="button" onClick={onDismiss} disabled={busy}>
          Later
        </button>
      </div>
    </aside>
  );
}
