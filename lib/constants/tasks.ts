import { TaskPriority, TaskStatus } from "@/generated/prisma/enums";

/** Left-to-right order of the board. The only place column order is defined. */
export const BOARD_COLUMNS = [
  {
    status: TaskStatus.TODO,
    label: "To Do",
    empty: "Nothing queued. Add a task to start the log.",
  },
  {
    status: TaskStatus.IN_PROGRESS,
    label: "In Progress",
    empty: "Nothing started yet.",
  },
  {
    status: TaskStatus.COMPLETED,
    label: "Completed",
    empty: "Nothing finished yet.",
  },
] as const;

export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  TODO: "To Do",
  IN_PROGRESS: "In Progress",
  COMPLETED: "Completed",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low priority",
  MEDIUM: "Medium priority",
  HIGH: "High priority",
};

export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 2000;
/** Thirty days. High enough never to be hit in practice, low enough to bound the column. */
export const TASK_ESTIMATE_MAX_MINUTES = 60 * 24 * 30;
