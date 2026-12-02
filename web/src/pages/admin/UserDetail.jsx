// /admin/users/:id (F48, F04, spec 12.2): profile, addresses, orders; block with a reason,
// unblock, reset password (shown once). Admin accounts have no buttons: the server refuses.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, UserX } from 'lucide-react';
import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { blockUser, getUser, resetUserPassword, unblockUser } from '../../api/admin.js';
import { BlockDialog } from '../../components/admin/BlockDialog.jsx';
import { TempPassword } from '../../components/admin/TempPassword.jsx';
import { addressLine } from '../../components/address/addressText.js';
import { formatRs } from '../../components/catalog/format.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const when = (iso) =>
  iso ? new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium' }).format(new Date(iso)) : 'never';

export default function UserDetail() {
  const { id } = useParams();
  const queryClient = useQueryClient();
  const validId = /^\d+$/.test(id);
  const [dialog, setDialog] = useState(null); // 'block' or 'reset'
  const [password, setPassword] = useState(null); // shown once
  const user = useQuery({
    queryKey: ['admin', 'user', id],
    queryFn: () => getUser(id),
    enabled: validId,
    retry: (count, err) => err.status !== 404 && count < 2,
  });
  const change = useMutation({
    mutationFn: (run) => run(),
    onSuccess: (updated) => {
      queryClient.setQueryData(['admin', 'user', id], updated);
      queryClient.invalidateQueries({ queryKey: ['admin', 'users'] });
      queryClient.invalidateQueries({ queryKey: ['admin', 'riders'] });
      setDialog(null);
    },
  });
  const reset = useMutation({
    mutationFn: () => resetUserPassword(id),
    onSuccess: (reply) => {
      setPassword(reply.temp_password);
      setDialog(null);
      queryClient.invalidateQueries({ queryKey: ['admin', 'user', id] });
    },
  });

  if (!validId || user.error?.status === 404) {
    return (
      <EmptyState
        icon={UserX}
        title="User not found"
        action={
          <Link to="/admin/users" className="font-medium text-brand hover:underline">
            Back to users
          </Link>
        }
      />
    );
  }
  if (user.isPending) return <Skeleton className="h-64 w-full" />;
  if (user.isError) return <Alert>{user.error.message}</Alert>;

  const u = user.data;
  const close = () => {
    change.reset();
    reset.reset();
    setDialog(null);
  };
  return (
    <div className="max-w-4xl space-y-5">
      <Link
        to="/admin/users"
        className="inline-flex items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> All users
      </Link>
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">{u.full_name}</h1>
        <StatusBadge status={u.status} />
      </div>
      {u.status === 'BLOCKED' && (
        <Alert>
          Blocked on {when(u.blocked_at)}: “{u.blocked_reason}”
        </Alert>
      )}
      {password && (
        <TempPassword name={u.full_name} password={password} onClose={() => setPassword(null)} />
      )}
      {!dialog && <Alert>{change.error?.message}</Alert>}

      <Card>
        <dl className="grid gap-3 text-sm sm:grid-cols-[160px_1fr]">
          {[
            ['Email', u.email],
            ['Phone', u.phone],
            ['Role', u.role.toLowerCase()],
            ['Type', u.user_type.toLowerCase()],
            ['NUST reg. no', u.nust_reg_no ?? '—'],
            ['Joined', when(u.created_at)],
            ['Last login', when(u.last_login_at)],
            ['Password', u.must_change_password ? 'Must be changed at next login' : 'Set by user'],
          ].map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="break-words text-ink">{value}</dd>
            </div>
          ))}
        </dl>
        {u.role === 'ADMIN' ? (
          <p className="mt-4 text-sm text-muted">Admin accounts cannot be changed here.</p>
        ) : (
          <div className="mt-5 flex flex-wrap gap-3">
            <Button variant="secondary" onClick={() => setDialog('reset')}>
              Reset password
            </Button>
            {u.status === 'ACTIVE' ? (
              <Button
                variant="secondary"
                className="text-danger"
                onClick={() => setDialog('block')}
              >
                Block
              </Button>
            ) : (
              <Button
                loading={change.isPending}
                onClick={() => change.mutate(() => unblockUser(id))}
              >
                Unblock
              </Button>
            )}
          </div>
        )}
      </Card>

      {u.role === 'CUSTOMER' && (
        <>
          <Card className="space-y-2">
            <h2 className="font-heading text-lg font-bold text-ink">Saved addresses</h2>
            {u.addresses.length === 0 && <p className="text-sm text-muted">None.</p>}
            <ul className="space-y-1 text-sm text-ink">
              {u.addresses.map((a) => (
                <li key={a.address_id}>
                  {addressLine(a)}
                  {a.is_default && <span className="text-muted"> (default)</span>}
                </li>
              ))}
            </ul>
          </Card>
          <Card className="space-y-2">
            <h2 className="font-heading text-lg font-bold text-ink">Orders</h2>
            {u.orders.length === 0 && <p className="text-sm text-muted">No orders yet.</p>}
            <ul className="divide-y divide-line text-sm">
              {u.orders.map((o) => (
                <li
                  key={o.order_id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <Link
                    to={`/admin/orders/${o.order_id}`}
                    className="font-medium text-brand hover:underline"
                  >
                    Order #{o.order_id}
                  </Link>
                  <span className="text-muted">{when(o.placed_at)}</span>
                  <StatusBadge status={o.order_status} />
                  <span className="text-ink">{formatRs(o.total_amount)}</span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}

      <BlockDialog
        open={dialog === 'block'}
        name={u.full_name}
        loading={change.isPending}
        error={change.error?.message}
        onConfirm={(reason) => change.mutate(() => blockUser(id, reason))}
        onCancel={close}
      />
      <ConfirmDialog
        open={dialog === 'reset'}
        title={`Reset the password of ${u.full_name}?`}
        confirmLabel="Reset password"
        loading={reset.isPending}
        error={reset.error?.message}
        onConfirm={() => reset.mutate()}
        onCancel={close}
      >
        The old password stops working. You get a temporary password to give them, shown once.
      </ConfirmDialog>
    </div>
  );
}
