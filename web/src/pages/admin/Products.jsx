// /admin/products (F41, spec 12.2): every product, inactive ones too. Table with picture,
// name, category, price, stock (edit in place), low-stock badge, Featured / Active switches
// and an Edit button that opens the product form. Filters live in the URL like the shop's.
// Products are never deleted; switching Active off hides one from the shop.
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { PackageSearch, Pencil, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  getAdminCategories,
  getAdminProducts,
  setProductActive,
  updateProduct,
} from '../../api/admin.js';
import { categoryOptions } from '../../components/admin/categoryOptions.js';
import { StockEditor } from '../../components/admin/StockEditor.jsx';
import { Price } from '../../components/catalog/Price.jsx';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Toggle } from '../../components/ui/Toggle.jsx';

const PAGE_SIZE = 20;
const selectClass = `min-h-11 rounded-input border border-line bg-surface px-3 text-ink
  focus:outline-none focus:ring-2 focus:ring-brand`;

export default function Products() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [searchText, setSearchText] = useState(q);
  useEffect(() => setSearchText(q), [q]);

  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (!value) next.delete(key);
      else next.set(key, String(value));
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  const categories = useQuery({ queryKey: ['admin', 'categories'], queryFn: getAdminCategories });
  const products = useQuery({
    queryKey: ['admin', 'products', params.toString()],
    queryFn: () => getAdminProducts({ ...Object.fromEntries(params), page_size: PAGE_SIZE }),
    placeholderData: keepPreviousData,
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">Products</h1>
        <Link
          to="/admin/products/new"
          className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-4 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]
            focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
        >
          <Plus className="h-4 w-4" aria-hidden="true" /> New product
        </Link>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-end gap-3">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: searchText.trim() });
          }}
        >
          <label htmlFor="product-search" className="sr-only">
            Search products by name
          </label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted"
              aria-hidden="true"
            />
            <input
              id="product-search"
              type="search"
              placeholder="Search by name"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              className={`${selectClass} w-56 pl-9`}
            />
          </div>
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <label className="text-sm text-muted">
          <span className="sr-only">Category</span>
          <select
            value={params.get('category_id') ?? ''}
            onChange={(e) => update({ category_id: e.target.value })}
            className={selectClass}
          >
            <option value="">All categories</option>
            {categoryOptions(categories.data).map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
        <label className="text-sm text-muted">
          <span className="sr-only">Status</span>
          <select
            value={params.get('status') ?? ''}
            onChange={(e) => update({ status: e.target.value })}
            className={selectClass}
          >
            <option value="">Active and inactive</option>
            <option value="active">Active only</option>
            <option value="inactive">Inactive only</option>
          </select>
        </label>
        <label className="text-sm text-muted">
          <span className="sr-only">Stock</span>
          <select
            value={params.get('stock') ?? ''}
            onChange={(e) => update({ stock: e.target.value })}
            className={selectClass}
          >
            <option value="">Any stock</option>
            <option value="low">Low stock</option>
            <option value="out">Out of stock</option>
          </select>
        </label>
      </div>

      {products.isPending ? (
        <div className="space-y-2" role="status" aria-label="Loading products">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-16 w-full" />
          ))}
        </div>
      ) : products.isError ? (
        <div className="space-y-3">
          <Alert>{products.error.message}</Alert>
          <Button variant="secondary" onClick={() => products.refetch()}>
            Try again
          </Button>
        </div>
      ) : products.data.total === 0 ? (
        <EmptyState icon={PackageSearch} title="No products found">
          No product matches these filters.
        </EmptyState>
      ) : (
        <div className={`space-y-4 ${products.isPlaceholderData ? 'opacity-60' : ''}`}>
          <p className="text-sm text-muted">{products.data.total} products</p>
          {/* relative: keeps the hidden (sr-only) labels inside the scroll box on phones */}
          <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[900px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
                <tr>
                  <th scope="col" className="px-3 py-3">
                    Product
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Category
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Price
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Stock
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Featured
                  </th>
                  <th scope="col" className="px-3 py-3">
                    Active
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {products.data.data.map((p) => (
                  <ProductRow key={p.product_id} product={p} />
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={products.data.page}
            pageSize={products.data.page_size}
            total={products.data.total}
            onPage={(page) => update({ page })}
          />
        </div>
      )}
    </div>
  );
}

function ProductRow({ product: p }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState('');
  const toggle = useMutation({
    // Active has its own endpoint (spec 10.9); Featured is an ordinary field.
    mutationFn: ({ field, value }) =>
      field === 'is_active'
        ? setProductActive(p.product_id, value)
        : updateProduct(p.product_id, { [field]: value }),
    onSuccess: () => {
      setError('');
      queryClient.invalidateQueries({ queryKey: ['admin'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
    onError: (err) => setError(err.message),
  });

  return (
    <tr className={p.is_active ? '' : 'bg-canvas'}>
      <td className="px-3 py-2">
        <div className="flex items-center gap-3">
          <ProductImage
            src={p.image_url}
            alt=""
            className={`h-12 w-12 shrink-0 rounded-input border border-line ${p.is_active ? '' : 'opacity-50'}`}
          />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-ink">{p.product_name}</span>
            {!p.is_active && (
              <span className="ml-2 rounded-full bg-line px-2 py-0.5 text-xs text-muted">
                Inactive
              </span>
            )}
          </span>
          <Link
            to={`/admin/products/${p.product_id}`}
            aria-label={`Edit ${p.product_name}`}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium text-brand-dark ring-1 ring-inset ring-line transition-colors hover:bg-brand/10 hover:ring-brand/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
          >
            <Pencil className="h-3.5 w-3.5" aria-hidden="true" /> Edit
          </Link>
        </div>
        {error && (
          <p className="mt-1 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
      </td>
      <td className="px-3 py-2 text-muted">{p.category_name}</td>
      <td className="px-3 py-2">
        <Price price={p.price} unit={p.unit} />
      </td>
      <td className="px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <StockEditor product={p} compact />
          {Number(p.stock_qty) <= 0 ? (
            <span className="rounded-full bg-line px-2 py-0.5 text-xs font-medium text-muted">
              Out
            </span>
          ) : (
            p.is_low && (
              <span className="rounded-full bg-berry/10 px-2 py-0.5 text-xs font-medium text-berry">
                Low
              </span>
            )
          )}
        </div>
      </td>
      <td className="px-3 py-2">
        <Toggle
          checked={p.is_featured}
          label={`Featured: ${p.product_name}`}
          disabled={toggle.isPending}
          onChange={(value) => toggle.mutate({ field: 'is_featured', value })}
        />
      </td>
      <td className="px-3 py-2">
        <Toggle
          checked={p.is_active}
          label={`Active in the shop: ${p.product_name}`}
          disabled={toggle.isPending}
          onChange={(value) => toggle.mutate({ field: 'is_active', value })}
        />
      </td>
    </tr>
  );
}
