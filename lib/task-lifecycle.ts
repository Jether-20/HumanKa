/**
 * An open task whose last day has passed. It stays on the board until the user
 * finishes, continues, or archives it. Date-only keys are ordered lexically and
 * always represent Philippine days.
 */
export function isUnfinished(status: string, endDate: string, today: string): boolean {
  return (status === "TODO" || status === "IN_PROGRESS") && endDate < today;
}

export function scheduleIncludesDay(startDate: string, endDate: string, day: string): boolean {
  return startDate <= day && day <= endDate;
}
