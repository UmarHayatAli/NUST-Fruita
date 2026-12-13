// "2026-12-02T10:00:00Z" -> "2 Dec 2026"
export const placedDate = (iso) =>
  new Intl.DateTimeFormat('en-PK', { day: 'numeric', month: 'short', year: 'numeric' }).format(
    new Date(iso)
  );
