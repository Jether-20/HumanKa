"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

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
}: {
  id: string;
  title: string;
  defaults: TaskFieldDefaults;
}) {
  const detailsRef = useRef<HTMLDetailsElement>(null);

  const [saveState, saveAction, saving] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => updateTask(formData), null);

  const [archiveState, archiveAction, archiving] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => archiveTask(formData), null);

  useEffect(() => {
    if (saveState?.ok && detailsRef.current) detailsRef.current.open = false;
  }, [saveState]);

  const error = [saveState, archiveState].find(
    (state) => state && !state.ok
  ) as { ok: false; error: string } | undefined;

  return (
    <details ref={detailsRef} className="group/edit">
      <summary className="text-muted-foreground hover:text-foreground flex cursor-pointer list-none items-center gap-1.5 text-xs font-medium [&::-webkit-details-marker]:hidden">
        Edit
        <span
          aria-hidden
          className="font-mono leading-none transition-transform group-open/edit:rotate-45"
        >
          +
        </span>
      </summary>

      {/* One form, two actions: Save posts it to updateTask, and the archive
          button overrides the target with formAction. Nesting a second <form>
          for the archive would be invalid markup. */}
      <form action={saveAction} className="mt-4">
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
      </form>
    </details>
  );
}
