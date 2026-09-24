/** Date-only keys are ordered lexically and always represent Philippine days. */
export function isTaskExpired(dueDate: string, today: string): boolean {
  return dueDate < today;
}

export function scheduleIncludesDay(startDate: string, endDate: string, day: string): boolean {
  return startDate <= day && day <= endDate;
}
