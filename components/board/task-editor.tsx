"use client";

import { Loader2, Pencil, X } from "lucide-react";
import { useActionState, useId, useRef, useState } from "react";

import {
  TaskFields,
  type TaskFieldDefaults,
} from "@/components/board/task-fields";
import { useConfirm } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  archiveTask,
  updateTask,
  type ActionResult,
} from "@/lib/actions/tasks";

/**
 * A pencil button that opens the edit form in a dialog. The form mounts only
 * while open, so each opening starts from the card's current values.
 */
export function TaskEditor({
  id,
  title,
  defaults,
  triggerClassName,
}: {
  id: string;
  title: string;
  defaults: TaskFieldDefaults;
  triggerClassName?: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);

  const [saveState, saveAction, saving] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await updateTask(formData);
    if (result.ok) dialogRef.current?.close();
    return result;
  }, null);

  const [archiveState, archiveAction, archiving] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => archiveTask(formData), null);

  const error = [saveState, archiveState].find(
    (state) => state && !state.ok
  ) as { ok: false; error: string } | undefined;

  return (
    <>
      <Button
        type="button"
        size="icon"
        variant="ghost"
        className={triggerClassName}
        aria-label={`Edit ${title}`}
        title="Edit"
        onClick={() => {
          setOpen(true);
          dialogRef.current?.showModal();
        }}
      >
        <Pencil className="size-3.5" />
      </Button>

      <dialog
        ref={dialogRef}
        aria-labelledby={titleId}
        onClose={() => setOpen(false)}
        className="bg-card text-card-foreground m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/50"
      >
        <div className="p-5">
          <div className="mb-4 flex items-center justify-between gap-4">
            <h2 id={titleId} className="text-lg font-semibold">Edit task</h2>
            <form method="dialog">
              <Button type="submit" size="icon" variant="ghost" className="size-8" aria-label="Close">
                <X className="size-4" />
              </Button>
            </form>
          </div>

          {/* One form, two actions: Save posts it to updateTask, and the archive
              button overrides the target with formAction. Nesting a second <form>
              for the archive would be invalid markup. */}
          {open ? <form action={saveAction}>
            <input type="hidden" name="id" value={id} />
            <TaskFields defaults={defaults} />

            {error ? (
              <p className="text-destructive mt-4 text-sm" role="alert">
                {error.error}
              </p>
            ) : null}

            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Button type="submit" size="sm" disabled={saving || archiving}>
                {saving ? <Loader2 className="animate-spin" /> : null}
                Save
              </Button>
              <Button
                type="submit"
                size="sm"
                variant="ghost"
                formAction={archiveAction}
                disabled={saving || archiving}
                className="text-destructive hover:text-destructive hover:bg-destructive/10"
                onClick={async (event) => {
                  // Without JavaScript the form still posts and archives, which is
                  // safe: the task can be restored from Archive.
                  event.preventDefault();
                  const button = event.currentTarget;
                  const confirmed = await confirm({
                    title: `Archive “${title}”?`,
                    message: "It leaves the board and its timer stops. You can restore it from Archive.",
                    action: "Archive",
                  });
                  // Submitting with this button runs its formAction, not Save.
                  if (confirmed) button.form?.requestSubmit(button);
                }}
              >
                {archiving ? <Loader2 className="animate-spin" /> : null}
                Archive
              </Button>
            </div>

            <p className="text-muted-foreground mt-3 text-xs">
              Archiving takes the card off the board. You can restore it from Archive.
            </p>
          </form> : null}
        </div>
      </dialog>
    </>
  );
}
