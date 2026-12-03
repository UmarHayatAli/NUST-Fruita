// Category chips (F07, spec 12.3): "All" plus the top-level categories. When a parent with
// sub-categories is chosen, its children appear as a second row (e.g. Tropical -> Mangoes).
// Choosing a parent shows its children's products too (the API includes them).

function Chip({ active, onClick, children }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`min-h-11 shrink-0 rounded-full px-4 text-sm font-semibold transition-[background-color,color,box-shadow,transform]
        duration-150 ease-out active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand
        motion-reduce:active:scale-100
        ${active ? 'bg-ink text-white' : 'bg-surface text-ink ring-1 ring-inset ring-ink/15 hover:ring-ink/40'}`}
    >
      {children}
    </button>
  );
}

export function CategoryChips({ tree, selectedId, onSelect }) {
  // The top-level category that is selected, or whose child is selected.
  const parent = tree.find(
    (c) => c.category_id === selectedId || c.children.some((k) => k.category_id === selectedId)
  );
  return (
    <nav aria-label="Categories" className="space-y-2">
      <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
        <Chip active={!selectedId} onClick={() => onSelect(undefined)}>
          All
        </Chip>
        {tree.map((c) => (
          <Chip
            key={c.category_id}
            active={parent?.category_id === c.category_id}
            onClick={() => onSelect(c.category_id)}
          >
            {c.category_name}
          </Chip>
        ))}
      </div>
      {parent?.children.length > 0 && (
        <div className="flex flex-wrap gap-2 pl-2">
          <Chip
            active={selectedId === parent.category_id}
            onClick={() => onSelect(parent.category_id)}
          >
            All {parent.category_name}
          </Chip>
          {parent.children.map((k) => (
            <Chip
              key={k.category_id}
              active={selectedId === k.category_id}
              onClick={() => onSelect(k.category_id)}
            >
              {k.category_name}
            </Chip>
          ))}
        </div>
      )}
    </nav>
  );
}
