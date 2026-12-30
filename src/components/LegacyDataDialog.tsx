import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { tildePath } from "../lib/format";
import {
  deleteLegacyData,
  previewLegacyData,
  revealLegacyFolder,
} from "../lib/ipc";
import type { LegacyDeleteResult, LegacyFolder } from "../lib/types";

function reasonKey(agent: string) {
  switch (agent) {
    case "antigravity-ide":
      return "dialogs.legacy.reason.antigravity-ide" as const;
    case "gemini-cli":
      return "dialogs.legacy.reason.gemini-cli" as const;
    case "jetbrains-ai-assistant":
      return "dialogs.legacy.reason.jetbrains-ai-assistant" as const;
    default:
      return null;
  }
}

export function LegacyDataDialog({
  homeDir,
  onClose,
}: {
  homeDir: string;
  onClose: (changed: boolean) => void;
}) {
  const { t, bytes, age } = useI18n();
  const [folders, setFolders] = useState<LegacyFolder[] | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [deletePermanently, setDeletePermanently] = useState(false);
  const [results, setResults] = useState<Record<
    string,
    LegacyDeleteResult
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let active = true;
    void previewLegacyData().then(
      (items) => {
        if (active) setFolders(items);
      },
      (caught: unknown) => {
        if (active) setError(String(caught));
      },
    );
    return () => {
      active = false;
    };
  }, []);

  const confirm = async () => {
    setBusy(true);
    setError(null);
    try {
      const outcomes = await deleteLegacyData([...selected], deletePermanently);
      const byId: Record<string, LegacyDeleteResult> = {};
      for (const outcome of outcomes) {
        byId[outcome.id] = outcome;
      }
      setResults(byId);
      if (
        outcomes.some(
          (item) => item.status === "trashed" || item.status === "deleted",
        )
      ) {
        setChanged(true);
      }
    } catch (caught) {
      setError(String(caught));
    } finally {
      setBusy(false);
    }
  };

  const reveal = async (path: string) => {
    try {
      await revealLegacyFolder(path);
    } catch (caught) {
      setError(String(caught));
    }
  };

  const now = new Date();

  return (
    <div className="overlay">
      <div
        className="dialog dialog-scrollable"
        role="dialog"
        aria-modal="true"
        aria-labelledby="legacy-data-title"
      >
        <h2 id="legacy-data-title">{t("dialogs.legacy.title")}</h2>
        <div className="dialog-body">
          {error && <p role="alert">{error}</p>}
          {!folders && !error && <p role="status">{t("dialogs.working")}</p>}
          {folders?.length === 0 && <p>{t("dialogs.legacy.empty")}</p>}
          {!!folders?.length && (
            <>
              <p>{t("dialogs.legacy.note")}</p>
              <div className="memory-offer">
                <label>
                  <input
                    type="checkbox"
                    checked={deletePermanently}
                    disabled={busy || results !== null}
                    onChange={(event) =>
                      setDeletePermanently(event.target.checked)
                    }
                  />
                  <span>{t("dialogs.legacy.permanentChoice")}</span>
                </label>
                {deletePermanently && (
                  <p className="permanent-warning" role="alert">
                    {t("dialogs.legacy.permanentWarning")}
                  </p>
                )}
              </div>
              <ul className="preview-list">
                {folders.map((item) => {
                  const result = results?.[item.id];
                  const reason = item.workspaceXml
                    ? "dialogs.legacy.workspaceNote"
                    : reasonKey(item.agent);
                  const isSelected = selected.has(item.id);
                  return (
                    <li key={item.id} className="memory-offer">
                      <label>
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={busy || results !== null || item.running}
                          onChange={(event) => {
                            const next = new Set(selected);
                            if (event.target.checked) next.add(item.id);
                            else next.delete(item.id);
                            setSelected(next);
                          }}
                        />
                        <span className="preview-title">
                          <strong>{item.agentName}</strong>
                          <span className="muted">
                            {" · "}
                            {t("dialogs.legacy.meta", {
                              size: bytes(item.sizeBytes),
                              count: item.fileCount,
                            })}
                            {item.lastModified
                              ? ` · ${age(item.lastModified, now)}`
                              : ""}
                          </span>
                          {deletePermanently && isSelected && (
                            <span className="badge danger">
                              {t("dialogs.delete.permanentBadge")}
                            </span>
                          )}
                        </span>
                      </label>
                      <div>
                        <code className="workspace-path">
                          {tildePath(item.folder, homeDir)}
                        </code>{" "}
                        {results === null && (
                          <button
                            type="button"
                            className="quiet"
                            disabled={busy}
                            onClick={() => void reveal(item.folder)}
                          >
                            {t("dialogs.files.showInFolder")}
                          </button>
                        )}
                      </div>
                      {reason && <p className="muted">{t(reason)}</p>}
                      {item.running && (
                        <p className="item-warning">
                          {t("dialogs.legacy.running")}
                        </p>
                      )}
                      {result?.status === "trashed" && (
                        <p role="status">
                          {t(
                            item.workspaceXml
                              ? "dialogs.legacy.workspaceTrashed"
                              : "dialogs.legacy.trashed",
                          )}
                        </p>
                      )}
                      {result?.status === "deleted" && (
                        <p role="status">
                          {t(
                            item.workspaceXml
                              ? "dialogs.legacy.workspaceDeleted"
                              : "dialogs.legacy.deleted",
                          )}
                        </p>
                      )}
                      {(result?.status === "refused" ||
                        result?.status === "failed") && (
                        <p role="alert">
                          {t(
                            item.workspaceXml
                              ? "dialogs.legacy.workspaceKept"
                              : "dialogs.legacy.kept",
                            {
                              reason: result.message,
                            },
                          )}
                        </p>
                      )}
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
        <div className="actions">
          <button
            type="button"
            onClick={() => onClose(changed)}
            disabled={busy}
          >
            {t("dialogs.close")}
          </button>
          {results === null && !!folders?.length && (
            <button
              type="button"
              className="danger"
              disabled={busy || selected.size === 0}
              onClick={() => void confirm()}
            >
              {busy
                ? t("dialogs.working")
                : deletePermanently
                  ? t("dialogs.delete.confirmPermanent")
                  : t("dialogs.delete.confirmTrash")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
