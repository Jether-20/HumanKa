"use client";

import { createContext, use, useCallback, useId, useRef, useState } from "react";
import { Archive, Trash2 } from "lucide-react";

import { Button } from "@/components/ui/button";

type Question = {
  title: string;
  message: string;
  /** The confirming button, such as "Delete". */
  action: string;
  /** Styles the action as a warning. Leave out for what can easily be undone. */
  destructive?: boolean;
};

const ConfirmContext = createContext<((question: Question) => Promise<boolean>) | null>(null);

/** Asks before a delete or archive; resolves to false when dismissed any way. */
export function useConfirm() {
  const confirm = use(ConfirmContext);
  if (!confirm) throw new Error("useConfirm needs a ConfirmProvider above it.");
  return confirm;
}

/** One app-styled confirmation dialog, in place of the browser's own popup. */
export function ConfirmProvider({ children }: { children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const answer = useRef<((confirmed: boolean) => void) | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const id = useId();

  const confirm = useCallback((next: Question) => {
    const dialog = ref.current;
    if (!dialog || dialog.open) return Promise.resolve(false);
    setQuestion(next);
    dialog.showModal();
    return new Promise<boolean>((resolve) => { answer.current = resolve; });
  }, []);

  // Answered from the click itself: the close event comes later, when another
  // question may already be open.
  function settle(confirmed: boolean) {
    answer.current?.(confirmed);
    answer.current = null;
  }

  const Icon = question?.destructive ? Trash2 : Archive;
  return (
    <ConfirmContext value={confirm}>
      {children}
      <dialog
        ref={ref}
        role="alertdialog"
        aria-labelledby={`${id}-title`}
        aria-describedby={`${id}-message`}
        // Escape, or anything else that closed it without an answer.
        onClose={(event) => { if (!event.currentTarget.open) settle(false); }}
        // The content fills the dialog, so a click on the dialog itself is the backdrop.
        onClick={(event) => { if (event.target === event.currentTarget) { settle(false); event.currentTarget.close(); } }}
        className="bg-card text-card-foreground m-auto w-[min(26rem,calc(100vw-2rem))] rounded-2xl border p-0 shadow-2xl backdrop:bg-black/50 motion-safe:transition-[opacity,scale] motion-safe:duration-150 motion-safe:starting:open:scale-95 motion-safe:starting:open:opacity-0"
      >
        <form method="dialog" className="p-6">
          <div className="flex items-start gap-4">
            <span className={`flex size-10 shrink-0 items-center justify-center rounded-full ${question?.destructive ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"}`}>
              <Icon className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id={`${id}-title`} className="text-lg leading-snug font-semibold break-words">{question?.title}</h2>
              <p id={`${id}-message`} className="text-muted-foreground mt-2 text-sm leading-relaxed">{question?.message}</p>
            </div>
          </div>
          {/* Cancel comes first, so it has the focus when the dialog opens. */}
          <div className="mt-6 flex justify-end gap-2">
            <Button type="submit" variant="outline" onClick={() => settle(false)}>Cancel</Button>
            <Button type="submit" variant={question?.destructive ? "destructive" : "default"} onClick={() => settle(true)}>{question?.action}</Button>
          </div>
        </form>
      </dialog>
    </ConfirmContext>
  );
}
