import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { isDesktop } from "../folio";
import {
  actionForButton,
  DEFAULT_TABLET_BINDINGS,
  NOTEBOOK_BINDINGS,
  STYLUS_BUTTON_CODES,
  TABLET_ACTIONS,
  type TabletAction,
  type TabletBindings,
  tabletButtonId,
} from "../tablet-buttons";

type Props = {
  codes: number[];
  bindings: TabletBindings;
  last: number | null;
  saved: boolean;
  label: (code: number) => string;
  apply: (bindings: TabletBindings) => void;
  close: () => void;
};

export function TabletPanel({ codes, bindings, last, saved, label, apply, close }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (element?.showModal) element.showModal();
    else if (element) element.open = true;
    return () => element?.close?.();
  }, []);
  useEffect(() => {
    if (last !== null)
      dialog.current
        ?.querySelector('[data-pressed="true"]')
        ?.scrollIntoView?.({ block: "nearest" });
  }, [last]);

  const groups = [
    { title: t("tablet.stylus"), keys: STYLUS_BUTTON_CODES },
    {
      title: t("tablet.pad"),
      keys: codes.filter((code) => !STYLUS_BUTTON_CODES.some((key) => key === code)),
    },
  ];
  return (
    <dialog ref={dialog} className="tablet-panel" aria-label={t("tablet.title")} onCancel={close}>
      <div className="tablet-panel__head">
        <h2 className="tablet-panel__title">{t("tablet.title")}</h2>
        <button type="button" onClick={close}>
          {t("tablet.close")}
        </button>
      </div>
      <p className="tablet-panel__hint">{t("tablet.hint")}</p>
      <div className="tablet-panel__last" aria-live="polite">
        {last !== null
          ? t("tablet.lastPressed", { button: label(last) })
          : isDesktop && /linux/i.test(navigator.userAgent)
            ? t("tablet.pressedHint")
            : t("tablet.unavailable")}
      </div>
      <div className="tablet-panel__groups">
        {groups.map((group) => (
          <fieldset key={group.title}>
            <legend>{group.title}</legend>
            {group.keys.map((code) => (
              <label key={code} className="tablet-panel__row" data-pressed={last === code}>
                <span className="tablet-panel__name" title={tabletButtonId(code)}>
                  {label(code)}
                </span>
                <select
                  aria-label={label(code)}
                  value={actionForButton(bindings, code)}
                  onChange={(event) =>
                    apply({
                      ...bindings,
                      [tabletButtonId(code)]: event.target.value as TabletAction,
                    })
                  }
                >
                  {TABLET_ACTIONS.map((action) => (
                    <option key={action} value={action}>
                      {t(`tablet.actions.${action}`)}
                    </option>
                  ))}
                </select>
              </label>
            ))}
          </fieldset>
        ))}
      </div>
      {!saved && <p role="alert">{t("tablet.unsaved")}</p>}
      <p className="tablet-panel__hint">{t("tablet.presetHint")}</p>
      <div className="tablet-panel__foot">
        <button type="button" onClick={() => apply({ ...bindings, ...NOTEBOOK_BINDINGS })}>
          {t("tablet.notebook")}
        </button>
        <button type="button" onClick={() => apply({ ...DEFAULT_TABLET_BINDINGS })}>
          {t("tablet.reset")}
        </button>
      </div>
    </dialog>
  );
}
