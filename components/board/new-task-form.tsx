"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useEffect, useRef } from "react";

import { TaskFields } from "@/components/board/task-fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { createTask, type ActionResult } from "@/lib/actions/tasks";
import { cn } from "@/lib/utils";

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
    <details ref={detailsRef} className="group relative z-40">
      <summary
        className={cn(
          buttonVariants(),
          "cursor-pointer list-none [&::-webkit-details-marker]:hidden"
        )}
      >
        Add a task
        <span
          aria-hidden
          className="font-mono text-lg leading-none transition-transform group-open:rotate-45"
        >
          +
        </span>
      </summary>

      <form
        ref={formRef}
        action={formAction}
        className="bg-card absolute top-full right-0 mt-3 w-[min(28rem,calc(100vw-2rem))] rounded-xl border p-5 shadow-xl"
      >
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
