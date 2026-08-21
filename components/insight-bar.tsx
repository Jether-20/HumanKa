/**
 * The one bar mark used by both the landing page samples and the real
 * dashboard, so the two can never drift apart visually.
 *
 * Square at the baseline, 4px rounded at the data end. The track is a dimmer
 * step of the same hue, so state reads across the whole bar; `muted` is the
 * second shade, used for the baseline half of a this-against-that pair.
 */
export function InsightBar({
  percent,
  muted,
}: {
  percent: number;
  muted?: boolean;
}) {
  return (
    <div
      aria-hidden
      className="bg-chart-1/15 h-2 w-full overflow-hidden rounded-r-[4px]"
    >
      <div
        className={`h-full rounded-r-[4px] ${muted ? "bg-chart-1/45" : "bg-chart-1"}`}
        style={{ width: `${percent}%` }}
      />
    </div>
  );
}
