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
  MISSED: "Missed",
};

export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = {
  LOW: "Low priority",
  MEDIUM: "Medium priority",
  HIGH: "High priority",
};

export const TASK_TITLE_MAX = 200;
export const TASK_NOTES_MAX = 2000;

/** Every half hour in a day, stored as 24-hour `HH:mm` values. */
export const TASK_TIME_OPTIONS = Array.from({ length: 48 }, (_, index) => {
  const totalMinutes = index * 30;
  const hour = Math.floor(totalMinutes / 60);
  const minute = totalMinutes % 60;
  const displayHour = hour % 12 || 12;

  return {
    value: `${hour.toString().padStart(2, "0")}:${minute.toString().padStart(2, "0")}`,
    label: `${displayHour}:${minute.toString().padStart(2, "0")} ${hour < 12 ? "AM" : "PM"}`,
  };
});
