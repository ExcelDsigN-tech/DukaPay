export function KingdomProgressSkeleton() {
  return (
    <div className="space-y-4">
      <div className="h-8 w-1/3 rounded bg-subtle" />
      <div className="space-y-3">
        <div className="h-2 w-full rounded-full bg-subtle" />
        <div className="h-4 w-1/2 rounded bg-subtle" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-4 bg-subtle rounded-lg space-y-2">
            <div className="h-4 w-2/3 rounded bg-subtle" />
            <div className="h-6 w-1/2 rounded bg-subtle" />
          </div>
        ))}
      </div>
    </div>
  );
}
