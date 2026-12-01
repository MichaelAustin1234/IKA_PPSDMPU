export default function ProtectedLoading() {
  return (
    <div className="space-y-5 animate-pulse" aria-label="Memuat halaman...">
      {/* Header Skeleton */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        <div className="space-y-2">
          <div className="h-6 w-64 rounded-lg bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-3.5 w-80 max-w-full rounded-md bg-slate-200/60 dark:bg-slate-800/70" />
        </div>
        <div className="flex items-center gap-2">
          <div className="h-9 w-40 rounded-xl bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-9 w-36 rounded-xl bg-slate-200/70 dark:bg-slate-800/80" />
        </div>
      </div>

      {/* 4 Metric Cards Skeleton */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-3"
          >
            <div className="flex items-center justify-between">
              <div className="h-3 w-24 rounded bg-slate-200/80 dark:bg-slate-800" />
              <div className="h-4 w-4 rounded-full bg-slate-200/80 dark:bg-slate-800" />
            </div>
            <div className="h-7 w-20 rounded-lg bg-slate-200 dark:bg-slate-800" />
          </div>
        ))}
      </div>

      {/* Main Content Card Skeleton */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 space-y-4">
        <div className="flex items-center justify-between">
          <div className="h-4 w-48 rounded bg-slate-200/80 dark:bg-slate-800" />
          <div className="h-4 w-24 rounded bg-slate-200/60 dark:bg-slate-800/70" />
        </div>
        <div className="space-y-2.5 pt-2">
          {[1, 2, 3, 4, 5].map((row) => (
            <div
              key={row}
              className="h-11 w-full rounded-xl bg-slate-100 dark:bg-slate-800/60"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
