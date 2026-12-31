/** Shown the moment a group is opened, while its applicants and files load. */
export default function GroupLoading() {
  return (
    <div className="space-y-6" aria-busy="true" aria-live="polite">
      <p className="sv-eyebrow">Opening the group…</p>
      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-6">
          <div className="sv-card space-y-4 p-[18px]">
            <div className="sv-skel h-3 w-40" />
            <div className="sv-skel h-10 w-64" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="sv-skel h-10" />
              ))}
            </div>
          </div>
          <div className="sv-skel h-[76px] rounded-[14px]" />
          <div className="sv-card divide-y divide-[var(--sv-line-2)]">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="flex items-center gap-4 p-[18px]">
                <div className="sv-skel size-10" />
                <div className="flex-1 space-y-2">
                  <div className="sv-skel h-4 w-48" />
                  <div className="sv-skel h-3 w-72 max-w-full" />
                </div>
                <div className="sv-skel hidden h-[76px] w-[392px] md:block" />
              </div>
            ))}
          </div>
        </div>
        <div className="sv-card space-y-3 p-[18px] xl:self-start">
          <div className="sv-skel h-3 w-24" />
          <div className="sv-skel h-9 w-40" />
          <div className="sv-skel h-10" />
        </div>
      </div>
    </div>
  );
}
