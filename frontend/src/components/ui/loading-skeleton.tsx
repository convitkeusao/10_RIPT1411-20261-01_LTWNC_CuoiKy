export function LoadingRows(_props: {
  label: string;
  rows?: number;
  compact?: boolean;
}) {
  return null;
}

export function ProjectCardsLoading() {
  return (
    <div role="status">
      <span className="sr-only">Đang tải dự án…</span>
      <div aria-hidden="true" className="grid gap-4 motion-safe:animate-pulse sm:grid-cols-2 xl:grid-cols-3">
        {[0, 1, 2].map((card) => (
          <div key={card} className="flex min-h-48 flex-col justify-between gap-4 border border-border bg-card p-5">
            <div className="size-10 bg-muted" />
            <div className="grid gap-2">
              <div className="h-4 w-2/3 bg-muted" />
              <div className="h-3 w-4/5 bg-muted" />
            </div>
            <div className="border-t border-border pt-3">
              <div className="h-5 w-20 bg-muted" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function BoardLoading(_props: { list?: boolean } = {}) {
  return null;
}
