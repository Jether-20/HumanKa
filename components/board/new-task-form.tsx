"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

import { TaskFields } from "@/components/board/task-fields";
import { Button } from "@/components/ui/button";
import { createTask, type ActionResult } from "@/lib/actions/tasks";

export function NewTaskForm() {
  const detailsRef = useRef<HTMLDetailsElement>(null);
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, pending] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => createTask(formData), null);

  // On success the server has the task and the board has re-rendered around
  // this form, so clear the fields and fold the panel away. A failure leaves
  // everything as typed, next to the reason.
  useEffect(() => {
    if (!state?.ok) return;
    formRef.current?.reset();
    if (detailsRef.current) detailsRef.current.open = false;
  }, [state]);

  return (
    <details ref={detailsRef} className="bg-card group rounded-xl border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-medium [&::-webkit-details-marker]:hidden">
        Add a task
        <span
          aria-hidden
          className="text-muted-foreground group-open:text-delta font-mono text-lg leading-none transition-transform group-open:rotate-45"
        >
          +
        </span>
      </summary>

      <form ref={formRef} action={formAction} className="border-t px-5 py-5">
        <TaskFields />

        {state && !state.ok ? (
          <p className="text-destructive mt-4 text-sm" role="alert">
            {state.error}
          </p>
        ) : null}

        <Button type="submit" className="mt-5" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" /> : null}
          Add task
        </Button>
      </form>
    </details>
  );
}
