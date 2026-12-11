import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type RefObject,
} from "react";
import { useI18n } from "../i18n/context";
import type { SessionRow } from "../lib/types";

export interface RowMenuActions {
  onShowFiles: (session: SessionRow) => void;
  onReveal: (path: string) => void;
  onResume: (session: SessionRow, desktop: boolean) => void;
  onCopyId: (session: SessionRow) => void;
}

interface Props extends RowMenuActions {
  session: SessionRow;
}

interface ContextMenuProps extends RowMenuActions {
  session: SessionRow;
  x: number;
  y: number;
  onClose: () => void;
}

const MENU_HEIGHT = 110;
const EDGE_MARGIN = 4;

/**
 * The table scrolls inside its own container, which would clip an absolutely placed menu on
 * the last rows, so the menu is fixed to the viewport and follows its button when it scrolls.
 */
function placement(button: HTMLElement, height: number): CSSProperties {
  const rect = button.getBoundingClientRect();
  const right = window.innerWidth - rect.right;
  return rect.bottom + height > window.innerHeight
    ? { right, bottom: window.innerHeight - rect.top + 4 }
    : { right, top: rect.bottom + 4 };
}

function clampToViewport(
  x: number,
  y: number,
  width: number,
  height: number,
): CSSProperties {
  const left =
    x + width + EDGE_MARGIN > window.innerWidth
      ? Math.max(EDGE_MARGIN, x - width)
      : Math.max(EDGE_MARGIN, x);
  const top =
    y + height + EDGE_MARGIN > window.innerHeight
      ? Math.max(EDGE_MARGIN, y - height)
      : Math.max(EDGE_MARGIN, y);
  return { left, top };
}

function RowMenuList({
  session,
  style,
  menuRef,
  onChoose,
  onShowFiles,
  onReveal,
  onResume,
  onCopyId,
}: RowMenuActions & {
  session: SessionRow;
  style: CSSProperties;
  menuRef?: RefObject<HTMLDivElement | null>;
  onChoose: (action: () => void) => void;
}) {
  const { t } = useI18n();
  const revealPath = session.files[0] ?? session.database;
  const desktopAgent = t(
    session.agent === "codex" ? "resume.codexDesktop" : "resume.claudeDesktop",
  );

  return (
    <div
      ref={menuRef}
      className="filter-menu row-menu-list"
      role="menu"
      style={style}
      onContextMenu={(event) => event.preventDefault()}
    >
      {session.canResume && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onChoose(() => onResume(session, false))}
        >
          {t(
            session.partOfParent ? "resume.parentTerminal" : "resume.terminal",
            { agent: session.agentName },
          )}
        </button>
      )}
      {session.canResumeDesktop && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onChoose(() => onResume(session, true))}
        >
          {t(session.partOfParent ? "resume.parentDesktop" : "resume.desktop", {
            agent: desktopAgent,
          })}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => onChoose(() => onShowFiles(session))}
      >
        {t("table.files")}
      </button>
      {revealPath && (
        <button
          type="button"
          role="menuitem"
          onClick={() => onChoose(() => onReveal(revealPath))}
        >
          {t("dialogs.files.showInFolder")}
        </button>
      )}
      <button
        type="button"
        role="menuitem"
        onClick={() => onChoose(() => onCopyId(session))}
      >
        {t("table.copyId")}
      </button>
    </div>
  );
}

export function RowContextMenu({
  session,
  x,
  y,
  onClose,
  onShowFiles,
  onReveal,
  onResume,
  onCopyId,
}: ContextMenuProps) {
  const menu = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<CSSProperties>({ left: x, top: y });

  useLayoutEffect(() => {
    const rect = menu.current?.getBoundingClientRect();
    setStyle(
      rect && (rect.width > 0 || rect.height > 0)
        ? clampToViewport(x, y, rect.width, rect.height)
        : { left: x, top: y },
    );
  }, [x, y, session.uid]);

  useEffect(() => {
    const onPointer = (event: PointerEvent) => {
      if (!menu.current?.contains(event.target as Node)) onClose();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onClose, true);
    window.addEventListener("resize", onClose);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onClose, true);
      window.removeEventListener("resize", onClose);
    };
  }, [onClose]);

  const choose = (action: () => void) => {
    onClose();
    action();
  };

  return (
    <RowMenuList
      session={session}
      style={style}
      menuRef={menu}
      onChoose={choose}
      onShowFiles={onShowFiles}
      onReveal={onReveal}
      onResume={onResume}
      onCopyId={onCopyId}
    />
  );
}

export function RowMenu({
  session,
  onShowFiles,
  onReveal,
  onResume,
  onCopyId,
}: Props) {
  const { t } = useI18n();
  const [style, setStyle] = useState<CSSProperties | null>(null);
  const anchor = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const label = session.title ?? session.id;

  const menuHeight =
    MENU_HEIGHT +
    32 * (Number(session.canResume) + Number(session.canResumeDesktop));

  useEffect(() => {
    if (!style) return;
    const close = () => setStyle(null);
    // Clicking a half-hidden last row scrolls it into view, which must not close the menu.
    const follow = () =>
      button.current && setStyle(placement(button.current, menuHeight));
    const onPointer = (event: PointerEvent) => {
      if (!anchor.current?.contains(event.target as Node)) close();
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        button.current?.focus();
      }
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("contextmenu", close);
    window.addEventListener("keydown", onKey);
    window.addEventListener("scroll", follow, true);
    window.addEventListener("resize", follow);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("contextmenu", close);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", follow, true);
      window.removeEventListener("resize", follow);
    };
  }, [style, menuHeight]);

  const choose = (action: () => void) => {
    setStyle(null);
    action();
  };

  return (
    <div className="row-menu" ref={anchor}>
      <button
        ref={button}
        type="button"
        className="row-menu-button"
        aria-haspopup="menu"
        aria-expanded={style !== null}
        aria-label={t("table.rowMenu", { title: label })}
        title={t("table.actions")}
        onClick={(event) =>
          setStyle(style ? null : placement(event.currentTarget, menuHeight))
        }
      >
        <svg viewBox="0 0 16 16" aria-hidden="true">
          <circle cx="3.5" cy="8" r="1.3" fill="currentColor" />
          <circle cx="8" cy="8" r="1.3" fill="currentColor" />
          <circle cx="12.5" cy="8" r="1.3" fill="currentColor" />
        </svg>
      </button>
      {style && (
        <RowMenuList
          session={session}
          style={style}
          onChoose={choose}
          onShowFiles={onShowFiles}
          onReveal={onReveal}
          onResume={onResume}
          onCopyId={onCopyId}
        />
      )}
    </div>
  );
}
