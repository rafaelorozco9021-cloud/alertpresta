export default function Progress({
  value,
  total,
  tone = "gold",
}: {
  value: number;
  total: number;
  tone?: "gold" | "green";
}) {
  const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0;

  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-white/10">
      <div
        className={`h-full rounded-full ${
          tone === "green"
            ? "bg-gradient-to-r from-ok/70 to-ok"
            : "bg-gradient-to-r from-gold-dark via-gold to-gold-light"
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
