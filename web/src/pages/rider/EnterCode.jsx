// /rider/deliveries/:id/complete (F35, spec 12.2): the rider types the customer's 4-digit
// code. Wrong codes show how many tries are left; after 5 the page is locked and shows
// "Contact the admin" with the store's WhatsApp.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Lock, MessageCircle, PackageX } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getPublicSettings } from '../../api/catalog.js';
import { completeDelivery, getDeliveries } from '../../api/rider.js';
import { formatRs } from '../../components/catalog/format.js';
import { CodeInput } from '../../components/orders/CodeInput.jsx';
import { waLink } from '../../components/orders/contact.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const EMPTY = ['', '', '', ''];

export default function EnterCode() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [digits, setDigits] = useState(EMPTY);
  const [answer, setAnswer] = useState(null); // the last { result, attempts_left }

  const deliveries = useQuery({
    queryKey: ['rider', 'deliveries', 'active'],
    queryFn: () => getDeliveries('active'),
  });
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });

  const complete = useMutation({
    mutationFn: () => completeDelivery(id, digits.join('')),
    onSuccess: (reply) => {
      queryClient.invalidateQueries({ queryKey: ['rider'] });
      if (reply.result === 'OK') {
        navigate('/rider/deliveries', {
          replace: true,
          state: { notice: 'Delivered. The cash is recorded as collected by you.' },
        });
        return;
      }
      setAnswer(reply);
      setDigits(EMPTY);
    },
  });

  if (deliveries.isPending) return <Skeleton className="h-64 w-full" />;
  if (deliveries.isError) return <Alert>{deliveries.error.message}</Alert>;
  const delivery = deliveries.data.find((d) => String(d.delivery_id) === id);
  if (!delivery || delivery.delivery_status !== 'PICKED_UP') {
    return (
      <EmptyState
        icon={PackageX}
        title="Nothing to complete"
        action={
          <Link to="/rider/deliveries" className="font-medium text-brand hover:underline">
            Back to my deliveries
          </Link>
        }
      >
        This delivery is finished, not picked up yet, or not yours.
      </EmptyState>
    );
  }

  const left = answer?.attempts_left ?? delivery.attempts_left;
  const locked = left <= 0;
  return (
    <div className="space-y-5">
      <Link
        to="/rider/deliveries"
        className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"
      >
        <ArrowLeft className="h-4 w-4" aria-hidden="true" /> My deliveries
      </Link>
      <h1 className="font-heading text-2xl font-bold text-ink">
        Complete order #{delivery.order_id}
      </h1>

      {locked ? (
        <Card className="space-y-3 text-center">
          <Lock className="mx-auto h-10 w-10 text-danger" aria-hidden="true" />
          <h2 className="font-heading text-lg font-bold text-ink">Contact the admin</h2>
          <p className="text-muted">
            The code was wrong 5 times, so only the store can complete this delivery now.
          </p>
          {settings.data?.support_whatsapp && (
            <a
              href={waLink(settings.data.support_whatsapp)}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center gap-2 rounded-full bg-brand px-5 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]"
            >
              <MessageCircle className="h-5 w-5" aria-hidden="true" /> WhatsApp the store
            </a>
          )}
        </Card>
      ) : (
        <Card>
          <form
            className="space-y-5 text-center"
            onSubmit={(e) => {
              e.preventDefault();
              if (digits.every(Boolean)) complete.mutate();
            }}
          >
            <p className="text-ink">
              Collect <strong>{formatRs(delivery.total_amount)}</strong> cash, then ask{' '}
              {delivery.customer_name} for the 4-digit code.
            </p>
            <CodeInput value={digits} onChange={setDigits} disabled={complete.isPending} />
            {answer?.result === 'WRONG_CODE' && (
              <Alert>
                Wrong code. {left} {left === 1 ? 'try' : 'tries'} left.
              </Alert>
            )}
            <Alert>{complete.error?.message}</Alert>
            <Button
              type="submit"
              className="w-full"
              disabled={!digits.every(Boolean)}
              loading={complete.isPending}
            >
              Confirm
            </Button>
          </form>
        </Card>
      )}
    </div>
  );
}
