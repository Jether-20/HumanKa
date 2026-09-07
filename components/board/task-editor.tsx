"use client";

import { Loader2 } from "lucide-react";
import {
  useActionState,
  useState,
  type ReactNode,
} from "react";

import {
  TaskFields,
  type TaskFieldDefaults,
} from "@/components/board/task-fields";
import { Button } from "@/components/ui/button";
import {
  archiveTask,
  updateTask,
  type ActionResult,
} from "@/lib/actions/tasks";

export function TaskEditor({
  id,
  title,
  defaults,
  secondaryAction,
}: {
  id: string;
  title: string;
  defaults: TaskFieldDefaults;
  secondaryAction?: ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const [saveState, saveAction, saving] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => {
    const result = await updateTask(formData);
    if (result.ok) setOpen(false);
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
    <div>
      <div className="flex items-center gap-4">
        <button
          type="button"
          className="text-muted-foreground hover:text-foreground flex items-center gap-1.5 text-xs font-medium"
          aria-expanded={open}
          onClick={() => setOpen((current) => !current)}
        >
          Edit <span aria-hidden>{open ? "×" : "+"}</span>
        </button>
        {secondaryAction}
      </div>

      {/* One form, two actions: Save posts it to updateTask, and the archive
          button overrides the target with formAction. Nesting a second <form>
          for the archive would be invalid markup. */}
      {open ? <form action={saveAction} className="mt-4">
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
            onClick={(event) => {
              // There is no way to bring a task back from the board yet, so ask
              // first. Without JavaScript the form still posts and archives,
              // which is the safe outcome either way: the row and its whole
              // history stay in the database.
              if (!window.confirm(`Archive "${title}"?`)) {
                event.preventDefault();
              }
            }}
          >
            {archiving ? <Loader2 className="animate-spin" /> : null}
            Archive
          </Button>
        </div>

        <p className="text-muted-foreground mt-3 text-xs">
          Archiving takes the card off the board. Nothing is deleted — the task
          and its events stay in the log.
        </p>
      </form> : null}
    </div>
  );
}
