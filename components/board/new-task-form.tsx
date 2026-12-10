"use client";

import { Loader2, X } from "lucide-react";
import { useActionState, useEffect, useEffectEvent, useId, useRef, type RefObject } from "react";

import { TaskFields } from "@/components/board/task-fields";
import { Button, buttonVariants } from "@/components/ui/button";
import { createTask, type ActionResult } from "@/lib/actions/tasks";
import { cn } from "@/lib/utils";

/**
 * The create form, shared by the heading's "Add a task" panel and the To Do
 * column's add dialog so both post the same fields to the same action.
 */
function CreateTaskForm({ className, onCreated }: { className?: string; onCreated: () => void }) {
  const formRef = useRef<HTMLFormElement>(null);

  const [state, formAction, pending] = useActionState<
    ActionResult | null,
    FormData
  >(async (_previous, formData) => createTask(formData), null);

  // On success the server has the task and the board has re-rendered around
  // this form, so clear the fields and close the container. A failure leaves
  // everything as typed, next to the reason. Only a new result runs this.
  const created = useEffectEvent(onCreated);
  useEffect(() => {
    if (!state?.ok) return;
    formRef.current?.reset();
    created();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} className={className}>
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
  );
}

export function NewTaskForm() {
  const detailsRef = useRef<HTMLDetailsElement>(null);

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

      <CreateTaskForm
        className="bg-card absolute top-full right-0 mt-3 w-[min(28rem,calc(100vw-2rem))] rounded-xl border p-5 shadow-xl"
        onCreated={closeDetails}
      />
    </details>
  );

  function closeDetails() {
    if (detailsRef.current) detailsRef.current.open = false;
  }
}

/** A modal create form the To Do column opens from its header or empty state. */
export function AddTaskDialog({ ref }: { ref: RefObject<HTMLDialogElement | null> }) {
  const titleId = useId();

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      className="bg-card text-card-foreground m-auto w-[min(28rem,calc(100vw-2rem))] rounded-xl border p-0 shadow-2xl backdrop:bg-black/50"
    >
      <div className="p-5">
        <div className="mb-4 flex items-center justify-between gap-4">
          <h2 id={titleId} className="text-lg font-semibold">Add a task</h2>
          <form method="dialog">
            <Button type="submit" size="icon" variant="ghost" className="size-8" aria-label="Close">
              <X className="size-4" />
            </Button>
          </form>
        </div>
        <CreateTaskForm onCreated={closeDialog} />
      </div>
    </dialog>
  );

  function closeDialog() {
    ref.current?.close();
  }
}
