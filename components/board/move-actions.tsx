"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import type { TaskStatus } from "@/generated/prisma/enums";
import { moveTask, type ActionResult } from "@/lib/actions/tasks";
import { BOARD_COLUMNS } from "@/lib/constants/tasks";

/**
 * Moving is the thing people do most on a board, so it costs one click and is
 * never hidden behind a disclosure. With three columns there are only ever two
 * destinations, which fit on a card without crowding it.
 *
 * One form, one hidden id, and a submit button per destination carrying the
 * target column in its own name/value — so a single action covers both, and
 * there is no floating menu to clip against the column it sits in.
 */
export function MoveActions({
  id,
  title,
  status,
}: {
  id: string;
  title: string;
  status: TaskStatus;
}) {
  const [state, formAction, pending] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => moveTask(formData), null);

  const targets = BOARD_COLUMNS.filter((column) => column.status !== status);

  return (
    <div>
      <form action={formAction} className="flex flex-wrap gap-2">
        <input type="hidden" name="id" value={id} />
        {targets.map((column) => (
          <Button
            key={column.status}
            type="submit"
            name="status"
            value={column.status}
            size="sm"
            variant="outline"
            disabled={pending}
            aria-label={`Move “${title}” to ${column.label}`}
          >
            {pending ? <Loader2 className="animate-spin" /> : null}
            {column.label}
          </Button>
        ))}
      </form>

      {state && !state.ok ? (
        <p className="text-destructive mt-2 text-xs" role="alert">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
