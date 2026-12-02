// /checkout (F15, F51, F17, F19, F21, spec 12.2). Two steps:
//   1. Details: the address form starts EMPTY (F15). "Use my default address" or a saved
//      address fills it, and the customer can still edit it. WhatsApp number, delivery slot,
//      an optional note.
//   2. Review: items, totals, address, WhatsApp, slot, "Payment: Cash on delivery". Place
//      order calls the API once (button disabled while waiting) with an Idempotency-Key.
// On success the cart is empty and the customer goes to the new order's page.
import { checkoutSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MapPin, ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { CART, useCart } from '../../api/cart.js';
import { getPublicSettings } from '../../api/catalog.js';
import { getAddresses } from '../../api/me.js';
import { getSlots, newIdempotencyKey, placeOrder } from '../../api/orders.js';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { ADDRESS_FIELD_NAMES, AddressFields } from '../../components/address/AddressFields.jsx';
import { addressLine, addressToForm } from '../../components/address/addressText.js';
import { formatQty, formatRs } from '../../components/catalog/format.js';
import { SlotPicker } from '../../components/checkout/SlotPicker.jsx';
import { slotLabel } from '../../components/checkout/slotText.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Input, Select, Textarea } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const EMPTY = {
  ...addressToForm(null),
  slot_id: '',
  whatsapp_number: '',
  customer_note: '',
};
const FIELDS = [...ADDRESS_FIELD_NAMES, 'slot_id', 'whatsapp_number', 'customer_note'];
const SLOT_ERRORS = ['ERR_SLOT_FULL', 'ERR_SLOT_UNAVAILABLE'];

export default function Checkout() {
  const cart = useCart();
  const slots = useQuery({ queryKey: ['orders', 'slots'], queryFn: getSlots });
  const addresses = useQuery({ queryKey: ['me', 'addresses'], queryFn: getAddresses });
  const settings = useQuery({ queryKey: ['catalog', 'settings'], queryFn: getPublicSettings });

  if (cart.isPending || slots.isPending || addresses.isPending) {
    return (
      <div className="mx-auto max-w-3xl space-y-4" role="status" aria-label="Loading checkout">
        <Skeleton className="h-10 w-1/3" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  const loadError = cart.error ?? slots.error ?? addresses.error;
  if (loadError) return <Alert>{loadError.message}</Alert>;

  if (cart.data.items.length === 0) {
    return (
      <EmptyState
        icon={ShoppingBasket}
        title="Your cart is empty"
        action={
          <Link to="/shop" className="font-medium text-brand hover:underline">
            Browse fruit
          </Link>
        }
      >
        Add some fruit before checking out.
      </EmptyState>
    );
  }
  if (!cart.data.can_checkout) {
    return (
      <div className="mx-auto max-w-xl space-y-3">
        <Alert>Some items in your cart need your attention before you can check out.</Alert>
        <Link to="/cart" className="font-medium text-brand hover:underline">
          Go to your cart
        </Link>
      </div>
    );
  }

  return (
    <CheckoutForm
      cart={cart.data}
      days={slots.data}
      addresses={addresses.data}
      storeOpen={settings.data?.store_open !== false}
      refetchSlots={slots.refetch}
    />
  );
}

function CheckoutForm({ cart, days, addresses, storeOpen, refetchSlots }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [review, setReview] = useState(null); // the checked values, when on the review step
  const [placing, setPlacing] = useState(false);
  const [placeError, setPlaceError] = useState(null);
  const [formError, setFormError] = useState(null);
  const [filledFrom, setFilledFrom] = useState(null);
  // One key per checkout: repeats of the same Place order return the same order.
  const [idempotencyKey, setIdempotencyKey] = useState(() => newIdempotencyKey());

  const {
    register,
    handleSubmit,
    watch,
    getValues,
    reset,
    setError,
    formState: { errors, submitCount },
  } = useForm({ resolver: zodResolver(checkoutSchema), defaultValues: EMPTY });

  const defaultAddress = addresses.find((a) => a.is_default);
  const slots = days.flatMap((d) => d.slots.map((s) => ({ ...s, date: d.date })));

  // Fill the address part only; WhatsApp, slot and note stay as typed.
  function fillAddress(address) {
    reset({ ...getValues(), ...addressToForm(address) });
    setFilledFrom(address.address_id);
  }

  async function submit() {
    setPlacing(true);
    setPlaceError(null);
    try {
      const { order_id: orderId } = await placeOrder(review, idempotencyKey);
      queryClient.invalidateQueries({ queryKey: CART });
      queryClient.invalidateQueries({ queryKey: ['catalog'] }); // stock changed
      navigate(`/orders/${orderId}`, { replace: true, state: { placed: true } });
    } catch (err) {
      setPlacing(false);
      setIdempotencyKey(newIdempotencyKey());
      if (SLOT_ERRORS.includes(err.code)) {
        // Someone took the last place: show fresh slots and ask for another one.
        await refetchSlots();
        setReview(null);
        setError('slot_id', { type: 'server', message: err.message });
        return;
      }
      if (err.status === 422) {
        // A field the server refused: back to the form, message under the field.
        setReview(null);
        setFormError(applyServerError(err, setError, FIELDS));
        return;
      }
      if (err.code === 'ERR_STOCK' || err.code === 'ERR_INACTIVE') {
        queryClient.invalidateQueries({ queryKey: CART });
      }
      setPlaceError(err);
    }
  }

  if (review) {
    const slot = slots.find((s) => s.slot_id === review.slot_id);
    return (
      <div className="mx-auto max-w-3xl space-y-5">
        <button
          type="button"
          onClick={() => setReview(null)}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-muted hover:text-ink"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Edit details
        </button>
        <h1 className="font-heading text-3xl font-bold text-ink">Review your order</h1>

        <Card className="space-y-3">
          <h2 className="font-heading text-lg font-bold text-ink">Items</h2>
          <table className="w-full text-left text-sm">
            <thead className="text-xs uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="py-2">
                  Fruit
                </th>
                <th scope="col" className="py-2 text-right">
                  Amount
                </th>
                <th scope="col" className="py-2 text-right">
                  Price
                </th>
                <th scope="col" className="py-2 text-right">
                  Total
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {cart.items.map((i) => (
                <tr key={i.cart_item_id}>
                  <td className="py-2 text-ink">{i.product_name}</td>
                  <td className="py-2 text-right text-ink">{formatQty(i.quantity, i.unit)}</td>
                  <td className="py-2 text-right text-muted">{formatRs(i.price)}</td>
                  <td className="py-2 text-right text-ink">{formatRs(i.line_total)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-line text-base font-semibold">
                <td className="pt-3 text-ink" colSpan={3}>
                  Total (no delivery fee)
                </td>
                <td className="pt-3 text-right text-ink">{formatRs(cart.total)}</td>
              </tr>
            </tfoot>
          </table>
        </Card>

        <Card>
          <dl className="grid gap-3 text-sm sm:grid-cols-[160px_1fr]">
            <dt className="text-muted">Deliver to</dt>
            <dd className="text-ink">
              {addressLine({
                ...review,
                address_type: review.delivery_type,
                hostel_name:
                  review.delivery_type === 'HOSTEL'
                    ? hostelName(review.hostel_id, addresses, queryClient)
                    : undefined,
              })}
              {review.landmark && (
                <span className="block text-muted">Landmark: {review.landmark}</span>
              )}
            </dd>
            <dt className="text-muted">WhatsApp</dt>
            <dd className="text-ink">{review.whatsapp_number}</dd>
            <dt className="text-muted">Delivery slot</dt>
            <dd className="text-ink">{slot ? slotLabel(slot) : '—'}</dd>
            {review.customer_note && (
              <>
                <dt className="text-muted">Note</dt>
                <dd className="text-ink">{review.customer_note}</dd>
              </>
            )}
            <dt className="text-muted">Payment</dt>
            <dd className="font-medium text-ink">Cash on delivery</dd>
          </dl>
        </Card>

        {placeError && (
          <Alert>
            {placeError.message}
            {(placeError.code === 'ERR_STOCK' || placeError.code === 'ERR_INACTIVE') && (
              <>
                {' '}
                <Link to="/cart" className="font-medium underline">
                  Fix your cart
                </Link>
              </>
            )}
          </Alert>
        )}
        {!storeOpen && (
          <Alert>The store is not taking orders right now. Please try again later.</Alert>
        )}
        <Button
          onClick={submit}
          loading={placing}
          disabled={!storeOpen}
          className="w-full sm:w-auto"
        >
          Place order · {formatRs(cart.total)}
        </Button>
      </div>
    );
  }

  return (
    <form
      onSubmit={handleSubmit(
        (values) => {
          setFormError(null);
          setReview(values);
          window.scrollTo({ top: 0 });
        },
        () => setFormError(null)
      )}
      noValidate
      className="mx-auto max-w-3xl space-y-5"
    >
      <h1 className="font-heading text-3xl font-bold text-ink">Checkout</h1>
      {!storeOpen && (
        <Alert>The store is not taking orders right now. You can still look around.</Alert>
      )}
      <Alert>{formError}</Alert>
      {submitCount > 0 && Object.keys(errors).length > 0 && (
        <Alert>Please fix the highlighted fields.</Alert>
      )}

      <Card className="space-y-4">
        <h2 className="font-heading text-lg font-bold text-ink">Where should we deliver?</h2>
        {addresses.length > 0 && (
          <div className="flex flex-wrap items-end gap-3">
            {defaultAddress && (
              <Button variant="secondary" onClick={() => fillAddress(defaultAddress)}>
                <MapPin className="h-4 w-4" aria-hidden="true" /> Use my default address
              </Button>
            )}
            {addresses.length > 1 && (
              <div className="min-w-56 flex-1">
                <Select
                  label="Or pick a saved address"
                  value={filledFrom ?? ''}
                  onChange={(e) => {
                    const picked = addresses.find((a) => String(a.address_id) === e.target.value);
                    if (picked) fillAddress(picked);
                  }}
                >
                  <option value="">Choose…</option>
                  {addresses.map((a) => (
                    <option key={a.address_id} value={a.address_id}>
                      {addressLine(a)}
                    </option>
                  ))}
                </Select>
              </div>
            )}
          </div>
        )}
        {filledFrom && (
          <p className="text-sm text-muted">
            Filled from your saved address. You can still change anything below.
          </p>
        )}
        <AddressFields register={register} errors={errors} watch={watch} />
      </Card>

      <Card className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">WhatsApp number</h2>
        <Input
          label="WhatsApp number"
          type="tel"
          autoComplete="tel"
          placeholder="03XXXXXXXXX"
          hint="The rider messages you here about the delivery."
          error={errors.whatsapp_number?.message}
          {...register('whatsapp_number')}
        />
        {user.phone && (
          <button
            type="button"
            className="text-sm font-medium text-brand hover:underline"
            onClick={() => reset({ ...getValues(), whatsapp_number: user.phone })}
          >
            Use my phone number ({user.phone})
          </button>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-heading text-lg font-bold text-ink">Delivery slot</h2>
        <SlotPicker
          days={days}
          register={register}
          selected={watch('slot_id')}
          error={errors.slot_id?.message}
        />
      </Card>

      <Card>
        <Textarea
          label="Note for the rider (optional)"
          rows={2}
          maxLength={255}
          placeholder="e.g. Call me when you reach the gate"
          error={errors.customer_note?.message}
          {...register('customer_note')}
        />
      </Card>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/cart" className="text-sm text-muted hover:text-ink">
          Back to cart
        </Link>
        <Button type="submit" disabled={days.length === 0}>
          Review order · {formatRs(cart.total)}
        </Button>
      </div>
    </form>
  );
}

// The hostel's name for the review, from the saved addresses or the hostel list.
function hostelName(hostelId, addresses, queryClient) {
  const fromList = queryClient
    .getQueryData(['catalog', 'hostels'])
    ?.find((h) => h.hostel_id === hostelId)?.hostel_name;
  return fromList ?? addresses.find((a) => a.hostel_id === hostelId)?.hostel_name;
}
