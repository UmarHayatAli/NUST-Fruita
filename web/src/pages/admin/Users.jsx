// /admin/users (F48, spec 12.2): search and role/status filters, kept in the URL.
import { ROLES, USER_STATUSES } from '@fruita/shared';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Users as UsersIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { getUsers } from '../../api/admin.js';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge, statusLabel } from '../../components/ui/StatusBadge.jsx';

const field = `min-h-11 rounded-input border border-line bg-surface px-3 text-ink
  focus:outline-none focus:ring-2 focus:ring-brand`;
const ROLE_LABEL = { CUSTOMER: 'Customer', RIDER: 'Rider', ADMIN: 'Admin' };

export default function Users() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [text, setText] = useState(q);
  useEffect(() => setText(q), [q]);
  const users = useQuery({
    queryKey: ['admin', 'users', params.toString()],
    queryFn: () => getUsers({ ...Object.fromEntries(params), page_size: 20 }),
    placeholderData: keepPreviousData,
  });
  function update(changes) {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, String(value));
      else next.delete(key);
    }
    if (!('page' in changes)) next.delete('page');
    setParams(next);
  }

  return (
    <div className="space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Users</h1>
      <div className="flex flex-wrap gap-3">
        <form
          role="search"
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            update({ q: text.trim() });
          }}
        >
          <label htmlFor="user-search" className="sr-only">
            Search name, email or phone
          </label>
          <input
            id="user-search"
            type="search"
            maxLength={100}
            placeholder="Name, email or phone"
            value={text}
            onChange={(e) => setText(e.target.value)}
            className={`${field} w-56`}
          />
          <Button type="submit" variant="secondary">
            Search
          </Button>
        </form>
        <select
          aria-label="Role"
          value={params.get('role') ?? ''}
          onChange={(e) => update({ role: e.target.value })}
          className={field}
        >
          <option value="">All roles</option>
          {ROLES.map((r) => (
            <option key={r} value={r}>
              {ROLE_LABEL[r]}
            </option>
          ))}
        </select>
        <select
          aria-label="Status"
          value={params.get('status') ?? ''}
          onChange={(e) => update({ status: e.target.value })}
          className={field}
        >
          <option value="">Any status</option>
          {USER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {statusLabel(s)}
            </option>
          ))}
        </select>
      </div>

      {users.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : users.isError ? (
        <div className="space-y-3">
          <Alert>{users.error.message}</Alert>
          <Button variant="secondary" onClick={() => setParams({})}>
            Clear filters
          </Button>
        </div>
      ) : users.data.total === 0 ? (
        <EmptyState icon={UsersIcon} title="No users found">
          Nobody matches these filters.
        </EmptyState>
      ) : (
        <>
          <p className="text-sm text-muted">
            {users.data.total} user{users.data.total === 1 ? '' : 's'}
          </p>
          <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
                <tr>
                  {['User', 'Phone', 'Role', 'Status', 'Orders'].map((h) => (
                    <th key={h} scope="col" className="px-3 py-3">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {users.data.data.map((u) => (
                  <tr key={u.user_id}>
                    <td className="px-3 py-2">
                      <Link
                        to={`/admin/users/${u.user_id}`}
                        className="font-medium text-brand hover:underline"
                      >
                        {u.full_name}
                      </Link>
                      <span className="block text-xs text-muted">{u.email}</span>
                    </td>
                    <td className="px-3 py-2 text-ink">{u.phone}</td>
                    <td className="px-3 py-2 text-ink">{ROLE_LABEL[u.role]}</td>
                    <td className="px-3 py-2">
                      <StatusBadge status={u.status} />
                    </td>
                    <td className="px-3 py-2 text-ink">{u.order_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={users.data.page}
            pageSize={users.data.page_size}
            total={users.data.total}
            onPage={(page) => update({ page })}
          />
        </>
      )}
    </div>
  );
}
