// /shop (F07, F09, F10, spec 12.2): search bar, category chips, filter drawer, sort select,
// product grid (2 columns on phones, 4 on desktop) and pages. Everything the shopper chooses
// lives in the URL query (?q=mango&sort=price_asc&page=2), so a link or Back button shows
// exactly the same list.
import { PRODUCT_SORTS } from '@fruita/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { SearchX, SlidersHorizontal, Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { getCategories, getProducts } from '../../api/catalog.js';
import { CategoryChips } from '../../components/catalog/CategoryChips.jsx';
import { FilterDrawer } from '../../components/catalog/FilterDrawer.jsx';
import { formatRs } from '../../components/catalog/format.js';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { ProductCard } from '../../components/catalog/ProductCard.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const PAGE_SIZE = 20;
const GRID = 'grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3 lg:grid-cols-4';

const SORT_LABELS = {
  name: 'Name (A to Z)',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  popular: 'Most popular',
  rating: 'Top rated',
  newest: 'Newest',
};

// Reads the shop's state from the URL.
function readFilters(params) {
  const num = (key) => (params.get(key) ? Number(params.get(key)) : undefined);
  return {
    q: params.get('q') ?? '',
    category_id: num('category_id'),
    min_price: params.get('min_price') ?? undefined,
    max_price: params.get('max_price') ?? undefined,
    in_stock: params.get('in_stock') === 'true',
    sort: params.get('sort') ?? 'name',
    page: num('page') ?? 1,
  };
}

function GridSkeleton() {
  return (
    <div className={GRID} role="status" aria-label="Loading fruits">
      {Array.from({ length: 8 }, (_, i) => (
        <div key={i} className="space-y-2">
          <Skeleton className="aspect-square w-full rounded-tile" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-4 w-1/2" />
        </div>
      ))}
    </div>
  );
}

export default function Shop() {
  const [params, setParams] = useSearchParams();
  const filters = readFilters(params);
  const [searchText, setSearchText] = useState(filters.q);
  const [drawerOpen, setDrawerOpen] = useState(false);

  // Keep the search box in step with the URL (e.g. after Back or "Clear all").
  useEffect(() => setSearchText(filters.q), [filters.q]);

  // Changes the URL. Any change other than the page number goes back to page 1.
  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value === undefined || value === '' || value === false) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes) || next.get('page') === '1') next.delete('page');
    if (next.get('sort') === 'name') next.delete('sort');
    setParams(next);
  }

  const categories = useQuery({ queryKey: ['catalog', 'categories'], queryFn: getCategories });
  const products = useQuery({
    queryKey: ['catalog', 'products', params.toString()],
    queryFn: () => getProducts({ ...Object.fromEntries(params), page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  const filterCount =
    (filters.min_price !== undefined || filters.max_price !== undefined ? 1 : 0) +
    (filters.in_stock ? 1 : 0);
  const anyFilter = Boolean(filters.q || filters.category_id || filterCount);
  const clearAll = () => setParams(filters.sort === 'name' ? {} : { sort: filters.sort });

  const priceText =
    filters.min_price !== undefined && filters.max_price !== undefined
      ? `${formatRs(filters.min_price)} to ${formatRs(filters.max_price)}`
      : filters.min_price !== undefined
        ? `From ${formatRs(filters.min_price)}`
        : filters.max_price !== undefined
          ? `Up to ${formatRs(filters.max_price)}`
          : null;

  const data = products.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-6">
        <div>
          <h1 className="font-display text-page text-ink">Shop</h1>
          <p className="mt-2 text-lg text-muted">Fresh fruit by the kilo, dozen or piece.</p>
        </div>

        {/* Search (F09) */}
        <form
          role="search"
          className="flex w-full gap-2 md:w-[440px]"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: searchText.trim() });
          }}
        >
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <label htmlFor="shop-search" className="sr-only">
              Search fruit
            </label>
            <input
              id="shop-search"
              type="search"
              maxLength={100}
              placeholder="Search, e.g. mango"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className="block min-h-12 w-full rounded-full border border-ink/15 bg-surface pl-11 pr-4 text-ink transition-[border-color,box-shadow]
              placeholder:text-muted/70 hover:border-ink/30 focus:border-brand focus:outline-none focus:ring-2 focus:ring-brand/30"
            />
          </div>
          <Button type="submit" size="lg">
            Search
          </Button>
        </form>
      </div>

      {/* Categories (F07) */}
      {categories.data && (
        <CategoryChips
          tree={categories.data}
          selectedId={filters.category_id}
          onSelect={(id) => update({ category_id: id })}
        />
      )}

      {/* Filters and sort (F09, F10) */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => setDrawerOpen(true)}>
            <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
            Filters{filterCount > 0 && ` (${filterCount})`}
          </Button>
          {priceText && (
            <FilterTag
              label={priceText}
              onRemove={() => update({ min_price: '', max_price: '' })}
            />
          )}
          {filters.in_stock && (
            <FilterTag label="In stock only" onRemove={() => update({ in_stock: false })} />
          )}
          {filters.q && <FilterTag label={`"${filters.q}"`} onRemove={() => update({ q: '' })} />}
          {anyFilter && (
            <button
              type="button"
              onClick={clearAll}
              className="min-h-11 px-2 text-sm font-medium text-brand underline-offset-2 hover:underline"
            >
              Clear all
            </button>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-muted">
          Sort by
          <select
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="min-h-11 rounded-full border border-ink/15 bg-surface px-4 font-semibold text-ink hover:border-ink/30 focus:outline-none focus:ring-2 focus:ring-brand"
          >
            {PRODUCT_SORTS.map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Results */}
      {products.isPending ? (
        <GridSkeleton />
      ) : products.isError ? (
        <div className="space-y-3">
          <Alert>
            {products.error.status === 422
              ? 'Some filters in the address are not valid.'
              : products.error.message}
          </Alert>
          <div className="flex gap-3">
            <Button variant="secondary" onClick={() => products.refetch()}>
              Try again
            </Button>
            <Button variant="ghost" onClick={clearAll}>
              Clear filters
            </Button>
          </div>
        </div>
      ) : data.total === 0 ? (
        <EmptyState
          display
          icon={SearchX}
          title="No fruit found"
          action={
            anyFilter && (
              <Button variant="secondary" onClick={clearAll}>
                Clear all filters
              </Button>
            )
          }
        >
          {anyFilter
            ? 'Nothing matches these choices. Try another search or fewer filters.'
            : 'The shop has no fruit right now. Please check back soon.'}
        </EmptyState>
      ) : (
        <div className={`space-y-6 ${products.isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-sm text-muted" aria-live="polite">
            {data.total} {data.total === 1 ? 'fruit' : 'fruits'}
          </p>
          <div className={GRID}>
            {data.data.map((p) => (
              <ProductCard key={p.product_id} product={p} />
            ))}
          </div>
          <Pagination
            page={data.page}
            pageSize={data.page_size}
            total={data.total}
            onPage={(page) => {
              update({ page });
              window.scrollTo({ top: 0 });
            }}
          />
        </div>
      )}

      <FilterDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        current={filters}
        onApply={(changes) => {
          update(changes);
          setDrawerOpen(false);
        }}
      />
    </div>
  );
}

// A small removable tag that shows an active filter.
function FilterTag({ label, onRemove }) {
  return (
    <span className="inline-flex min-h-9 items-center gap-1 rounded-full bg-brand-soft pl-3 text-sm text-brand-dark">
      {label}
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Remove filter ${label}`}
        className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-brand/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>
    </span>
  );
}
