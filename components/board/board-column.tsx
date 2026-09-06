import { FolderKanban } from "lucide-react";

import { TaskCard } from "@/components/board/task-card";
import type { BoardTask } from "@/lib/tasks";

export function BoardColumn({
  id,
  label,
  empty,
  tasks,
}: {
  id: string;
  label: string;
  empty: string;
  tasks: BoardTask[];
}) {
  const headingId = `column-${id}`;

  return (
    <section aria-labelledby={headingId} className="flex min-w-72 flex-col">
      <header className="bg-card flex w-fit min-w-44 items-center gap-2 rounded-t-xl border border-b-0 px-4 py-3">
        <FolderKanban className="text-delta size-4" />
        <h2
          id={headingId}
          className="text-sm font-semibold"
        >
          {label}
        </h2>
        <span className="bg-secondary text-muted-foreground ml-auto rounded-full px-2 py-0.5 font-mono text-xs tabular-nums">
          {tasks.length}
        </span>
      </header>

      <div className="bg-card/40 min-h-80 flex-1 rounded-tr-xl rounded-b-xl border p-3">
        {tasks.length === 0 ? (
          <p className="text-muted-foreground p-2 text-sm leading-relaxed">
            {empty}
          </p>
        ) : (
          <ol className="grid gap-4">
            {tasks.map((task) => (
              <li key={task.id}>
                <TaskCard task={task} />
              </li>
            ))}
          </ol>
        )}
      </div>
    </section>
  );
}
