import {
  DropdownMenuItem,
  DropdownMenuLabel,
} from "../../components/ui/dropdown-menu";
import { backupDot, formatBackupAge, type BackupDotAction } from "../../domain/backupStatus";
import { useNow } from "../../hooks/useNow";
import {
  useAutoBackupStatus,
  useBackupFolderName,
  useBackupWarning,
  useLastBackupAt,
} from "../../store/selectors";
import { exportBackup } from "./backup";
import { chooseBackupFolder, isAutoBackupSupported, resumeBackups, turnOffAutoBackup } from "./autoBackup";
import styles from "./BackupMenuItems.module.css";

/** How often "9 days ago" is recomputed while the page stays open. */
const TICK_MS = 60_000;

/**
 * The small orange dot beside the board's name (BD-8). It means "your backup
 * needs you": no backup yet, none for a week, or automatic backup has
 * stopped. Pointing at it says which, in plain words, and a click does the
 * thing it asks for (`domain/backupStatus.ts` `backupDot`). Renders nothing
 * while backups are fine.
 *
 * `onOpenMenu` opens the board menu, for the one case whose answer is a
 * line of text there rather than an action.
 */
export function BackupDot({ onOpenMenu }: { readonly onOpenMenu: () => void }) {
  const status = useAutoBackupStatus();
  const warning = useBackupWarning();
  const lastBackupAt = useLastBackupAt();
  const now = useNow(TICK_MS);
  const dot = backupDot({ status, warning, lastBackupAt, now });
  if (!dot) return null;

  const actions: Record<BackupDotAction, () => void> = {
    "back-up": () => void exportBackup(),
    resume: () => void resumeBackups(),
    "choose-folder": () => void chooseBackupFolder(),
    "open-menu": onOpenMenu,
  };

  return (
    <button
      type="button"
      className={styles.dot}
      onClick={actions[dot.action]}
      data-control="backup-dot"
      aria-label={dot.tip}
      data-tip={dot.tip}
    />
  );
}

/**
 * One quiet line in the board menu saying how backups stand, with the action
 * that fits: a reminder with "Back up now" when automatic backup is off, a
 * plain status when it is working, "Resume backups" or "Choose folder…" when
 * it has stopped. Plus a warning line when an unreadable board is holding
 * automatic backups back. The whole row is the button, so it is as easy to
 * hit as any other menu item.
 */
export function BackupStatusLine() {
  const status = useAutoBackupStatus();
  const folderName = useBackupFolderName();
  const warning = useBackupWarning();
  const lastBackupAt = useLastBackupAt();
  const now = useNow(TICK_MS);
  const age = lastBackupAt === null ? null : formatBackupAge(lastBackupAt, now);

  return (
    <>
      {status === "active" ? (
        <DropdownMenuLabel className={styles.status}>
          Backing up to {folderName} · last saved {age ?? "not yet"}
        </DropdownMenuLabel>
      ) : status === "needs-permission" ? (
        <DropdownMenuItem onSelect={() => void resumeBackups()}>
          <span className={styles.status}>Backups paused</span>
          <span className={styles.action}>Resume backups</span>
        </DropdownMenuItem>
      ) : status === "folder-error" ? (
        <DropdownMenuItem onSelect={() => void chooseBackupFolder()}>
          <span className={styles.status}>Can’t write to the backup folder</span>
          <span className={styles.action}>Choose folder…</span>
        </DropdownMenuItem>
      ) : (
        <DropdownMenuItem onSelect={exportBackup}>
          <span className={styles.status}>Last backup: {age ?? "never"}</span>
          <span className={styles.action}>Back up now</span>
        </DropdownMenuItem>
      )}
      {warning && <DropdownMenuLabel className={styles.warning}>{warning}</DropdownMenuLabel>}
    </>
  );
}

/** "Automatic backup…" and "Turn off automatic backup". Renders nothing where
    the browser cannot write to a folder (Firefox, Safari). */
export function AutomaticBackupItems() {
  const status = useAutoBackupStatus();
  if (!isAutoBackupSupported()) return null;
  return (
    <>
      <DropdownMenuItem onSelect={() => void chooseBackupFolder()}>Automatic backup…</DropdownMenuItem>
      {status !== "off" && status !== "unsupported" && (
        <DropdownMenuItem onSelect={() => void turnOffAutoBackup()}>Turn off automatic backup</DropdownMenuItem>
      )}
    </>
  );
}
