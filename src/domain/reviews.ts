/** Customers may review a completed reservation during this window after completion. */
export const REVIEW_WINDOW_DAYS = 90;

export function isWithinReviewWindow(completedAt: Date | null, now: Date = new Date()): boolean {
  return !!completedAt && now.getTime() - completedAt.getTime() < REVIEW_WINDOW_DAYS * 86_400_000;
}
