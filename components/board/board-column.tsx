import { FolderKanban } from "lucide-react";

import { TaskCard } from "@/components/board/task-card";
import { TaskDropZone } from "@/components/board/task-drop-zone";
import type { TaskStatus } from "@/generated/prisma/enums";
import type { BoardTask } from "@/lib/tasks";

export function BoardColumn({
  id,
  status,
  label,
  empty,
  tasks,
}: {
  id: string;
  status: TaskStatus;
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

      <TaskDropZone
        status={status}
        empty={empty}
        hasTasks={tasks.length > 0}
      >
        {tasks.map((task) => (
          <li key={task.id}>
            <TaskCard task={task} />
          </li>
        ))}
      </TaskDropZone>
    </section>
  );
}
