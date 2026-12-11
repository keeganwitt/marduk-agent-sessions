import { useEffect, useState } from "react";
import { useI18n } from "../i18n/context";
import { previewOrphanWorkspaces, trashOrphanWorkspaces } from "../lib/ipc";
import type { OrphanWorkspace, WorkspaceCleanup } from "../lib/types";

export function OrphanWorkspacesDialog({
  onClose,
}: {
  onClose: (changed: boolean) => void;
}) {
  const { t } = useI18n();
  const [workspaces, setWorkspaces] = useState<OrphanWorkspace[] | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [results, setResults] = useState<Record<
    string,
    WorkspaceCleanup
  > | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [changed, setChanged] = useState(false);

  useEffect(() => {
    let active = true;
    void previewOrphanWorkspaces().then(
      (items) => {
        if (active) setWorkspaces(items);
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
      const outcomes = await trashOrphanWorkspaces([...selected]);
      setResults(outcomes);
      if (Object.values(outcomes).some((item) => item.status === "trashed")) {
        setChanged(true);
      }
    } catch (caught) {
      setError(String(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="overlay">
      <div
        className="dialog dialog-scrollable"
        role="dialog"
        aria-modal="true"
        aria-labelledby="orphan-workspaces-title"
      >
        <h2 id="orphan-workspaces-title">{t("dialogs.workspace.orphans")}</h2>
        <div className="dialog-body">
          {error && <p role="alert">{error}</p>}
          {!workspaces && !error && <p role="status">{t("dialogs.working")}</p>}
          {workspaces?.length === 0 && <p>{t("dialogs.workspace.empty")}</p>}
          {!!workspaces?.length && (
            <>
              <p>{t("dialogs.workspace.orphanNote")}</p>
              <ul className="preview-list">
                {workspaces.map(({ threadId, folder }) => {
                  const result = results?.[threadId];
                  return (
                    <li key={threadId} className="memory-offer">
                      <label>
                        <input
                          type="checkbox"
                          checked={selected.has(threadId)}
                          disabled={busy || results !== null}
                          onChange={(event) => {
                            const next = new Set(selected);
                            if (event.target.checked) next.add(threadId);
                            else next.delete(threadId);
                            setSelected(next);
                          }}
                        />
                        <code className="workspace-path">{folder}</code>
                      </label>
                      {result?.status === "trashed" && (
                        <p role="status">{t("dialogs.workspace.trashed")}</p>
                      )}
                      {result?.status === "kept" && (
                        <p role="alert">
                          {t("dialogs.workspace.kept", {
                            reason: result.message,
                          })}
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
          {results === null && !!workspaces?.length && (
            <button
              type="button"
              className="danger"
              disabled={busy || selected.size === 0}
              onClick={() => void confirm()}
            >
              {busy ? t("dialogs.working") : t("dialogs.delete.confirmTrash")}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
