// /admin/reset-requests (D81): customers and riders who forgot their password and asked from the
// login page.
// The admin checks on WhatsApp that the request code came from the phone number on the account,
// then approves or rejects. On approval the server makes a temporary password that shows on the
// device that asked; the admin never sees it (BR13).
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MessageCircle } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { approveResetRequest, getResetRequests, rejectResetRequest } from '../../api/admin.js';
import { waLink } from '../../components/orders/contact.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const when = (iso) =>
  new Intl.DateTimeFormat('en-PK', { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(iso)
  );

// What happened to a request that is no longer waiting, in words.
function outcome(r) {
  if (r.state === 'APPROVED') return `Approved by ${r.handled_by_name}, ${when(r.handled_at)}`;
  if (r.state === 'REJECTED') return `Rejected by ${r.handled_by_name}, ${when(r.handled_at)}`;
  if (r.state === 'EXPIRED') return 'Expired: nobody answered in time';
  return 'Closed: they logged in, asked again, or got a reset from their user page';
}

export default function ResetRequests() {
  const queryClient = useQueryClient();
  const requests = useQuery({
    queryKey: ['admin', 'reset-requests'],
    queryFn: getResetRequests,
    refetchInterval: 60_000,
  });
  const [dialog, setDialog] = useState(null); // { request, approve }
  const [notice, setNotice] = useState(null);
  const decide = useMutation({
    mutationFn: ({ request, approve }) =>
      (approve ? approveResetRequest : rejectResetRequest)(request.request_id),
    onSuccess: (reply, { request, approve }) => {
      setNotice(
        approve
          ? `Approved. The temporary password now shows on the device ${request.full_name} asked from. They choose their own password when they log in.`
          : `Rejected. The password of ${request.full_name} stays as it was.`
      );
      setDialog(null);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['admin'] }),
  });

  const ask = (request, approve) => {
    decide.reset();
    setNotice(null);
    setDialog({ request, approve });
  };
  const close = () => {
    decide.reset();
    setDialog(null);
  };

  const r = dialog?.request;
  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h1 className="font-heading text-3xl font-bold text-ink">Password resets</h1>
        <p className="mt-1 text-muted">
          Customers and riders who forgot their password ask here from the login page. Before you
          approve, check on WhatsApp that the request code came from the phone number on the
          account.
        </p>
      </div>
      <Alert type="success">{notice}</Alert>

      {requests.isPending ? (
        <Skeleton className="h-40 w-full" />
      ) : requests.isError ? (
        <Alert>{requests.error.message}</Alert>
      ) : (
        <>
          <section aria-labelledby="waiting-title" className="space-y-3">
            <h2 id="waiting-title" className="font-heading text-lg font-bold text-ink">
              Waiting ({requests.data.open.length})
            </h2>
            {requests.data.open.length === 0 ? (
              <p className="text-sm text-muted">Nobody is waiting for a reset.</p>
            ) : (
              <ul className="space-y-3">
                {requests.data.open.map((request) => (
                  <li key={request.request_id}>
                    <WaitingCard
                      request={request}
                      onApprove={() => ask(request, true)}
                      onReject={() => ask(request, false)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section aria-labelledby="recent-title" className="space-y-3">
            <h2 id="recent-title" className="font-heading text-lg font-bold text-ink">
              Last 7 days
            </h2>
            {requests.data.recent.length === 0 ? (
              <p className="text-sm text-muted">None.</p>
            ) : (
              <Card className="!p-0">
                <ul className="divide-y divide-line text-sm">
                  {requests.data.recent.map((request) => (
                    <li key={request.request_id} className="flex flex-wrap gap-x-4 gap-y-1 p-4">
                      <Link
                        to={`/admin/users/${request.user_id}`}
                        className="font-medium text-brand hover:underline"
                      >
                        {request.full_name}
                      </Link>
                      <span className="text-muted">asked {when(request.requested_at)}</span>
                      <span className="w-full text-ink">{outcome(request)}</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </section>
        </>
      )}

      <ConfirmDialog
        open={Boolean(dialog)}
        title={
          dialog?.approve
            ? `Reset the password of ${r?.full_name}?`
            : `Reject the request of ${r?.full_name}?`
        }
        confirmLabel={dialog?.approve ? 'Approve reset' : 'Reject request'}
        danger={!dialog?.approve}
        loading={decide.isPending}
        error={decide.error?.message}
        onConfirm={() => decide.mutate(dialog)}
        onCancel={close}
      >
        {dialog?.approve ? (
          <>
            {r && !r.phone_matches && (
              <>
                <strong>
                  The phone they typed ({r.typed_phone}) is not the one on the account.
                </strong>{' '}
              </>
            )}
            Approve only if they sent you the code <strong>{r?.request_code}</strong> from{' '}
            {r?.phone}. Their old password stops working, and a temporary password appears on the
            device that asked.
          </>
        ) : (
          'Their password stays as it was. They see that the shop did not reset it.'
        )}
      </ConfirmDialog>
    </div>
  );
}

function WaitingCard({ request, onApprove, onReject }) {
  return (
    <Card className="p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              to={`/admin/users/${request.user_id}`}
              className="font-semibold text-brand hover:underline"
            >
              {request.full_name}
            </Link>
            {request.role === 'RIDER' && (
              <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-semibold text-ink">
                Rider
              </span>
            )}
            {request.account_status === 'BLOCKED' && <StatusBadge status="BLOCKED" />}
            {!request.phone_matches && (
              <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                Phone does not match the account
              </span>
            )}
          </div>
          {!request.phone_matches && (
            <p className="text-sm text-red-800">
              They typed {request.typed_phone}. Approve only if the code comes on WhatsApp from the
              number on the account, below. If nobody writes from it, reject.
            </p>
          )}
          <p className="break-words text-sm text-muted">{request.email}</p>
          <a
            href={waLink(request.phone)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-brand hover:underline"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {request.phone} on WhatsApp
          </a>
          <p className="text-sm text-muted">Asked {when(request.requested_at)}</p>
        </div>
        <div className="sm:text-right">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">Request code</p>
          <p className="font-mono text-2xl font-bold tracking-[0.2em] text-ink">
            {request.request_code}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={onApprove}>Approve reset</Button>
        <Button variant="secondary" onClick={onReject}>
          Reject
        </Button>
      </div>
    </Card>
  );
}
