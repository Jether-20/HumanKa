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
    <section aria-labelledby={headingId} className="flex flex-col">
      <header className="flex items-baseline justify-between border-b pb-3">
        <h2
          id={headingId}
          className="font-mono text-xs tracking-[0.2em] uppercase"
        >
          {label}
        </h2>
        <span className="text-muted-foreground font-mono text-xs tabular-nums">
          {tasks.length}
        </span>
      </header>

      {tasks.length === 0 ? (
        <p className="text-muted-foreground mt-4 text-sm">{empty}</p>
      ) : (
        <ol className="mt-4 grid gap-3">
          {tasks.map((task) => (
            <li key={task.id}>
              <TaskCard task={task} />
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}
