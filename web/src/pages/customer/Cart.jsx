// /cart (F13, F14, spec 12.2): lines with a quantity stepper (0.25 kg or 1, never above the
// stock), line totals, the grand total and Checkout. An item that became inactive or short
// of stock shows a badge that says why, and checkout stays blocked until it is fixed.
import { ShoppingBasket, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  clearCart,
  removeCartItem,
  updateCartItem,
  useCart,
  useCartMutation,
} from '../../api/cart.js';
import { formatQty, formatRs, stepFor } from '../../components/catalog/format.js';
import { Price } from '../../components/catalog/Price.jsx';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { QuantityStepper } from '../../components/catalog/QuantityStepper.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

// What each problem means for the customer, in words (never colour alone).
function problemText(item) {
  if (item.problem === 'INACTIVE') return 'No longer sold. Please remove it.';
  if (item.problem === 'OUT_OF_STOCK') return 'Out of stock. Please remove it.';
  if (item.problem === 'INSUFFICIENT_STOCK')
    return `Only ${formatQty(item.stock_qty, item.unit)} left. Lower the amount.`;
  return null;
}

export default function Cart() {
  const cart = useCart();
  const [confirmClear, setConfirmClear] = useState(false);
  const clear = useCartMutation(clearCart, { onSuccess: () => setConfirmClear(false) });

  if (cart.isPending) {
    return (
      <div className="space-y-3" role="status" aria-label="Loading your cart">
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-24 w-full" />
      </div>
    );
  }
  if (cart.isError) {
    return (
      <div className="space-y-3">
        <Alert>{cart.error.message}</Alert>
        <Button variant="secondary" onClick={() => cart.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const { items, total, can_checkout: canCheckout } = cart.data;
  if (items.length === 0) {
    return (
      <EmptyState
        display
        icon={ShoppingBasket}
        title="Your cart is empty"
        action={
          <Link
            to="/shop"
            className="inline-flex min-h-11 items-center rounded-full bg-brand px-6 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]"
          >
            Browse fruit
          </Link>
        }
      >
        Add some fresh fruit and it will wait here, even if you log out.
      </EmptyState>
    );
  }

  const problems = items.filter((i) => i.problem).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-page text-ink">Your cart</h1>
        <Button variant="ghost" className="text-danger" onClick={() => setConfirmClear(true)}>
          <Trash2 className="h-4 w-4" aria-hidden="true" /> Empty cart
        </Button>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] lg:items-start">
        <ul className="space-y-3" aria-label="Items in your cart">
          {items.map((item) => (
            <CartLine key={item.cart_item_id} item={item} />
          ))}
        </ul>

        <Card className="space-y-4 lg:sticky lg:top-4">
          <h2 className="font-heading text-lg font-bold text-ink">Summary</h2>
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-muted">
                {items.length} item{items.length === 1 ? '' : 's'}
              </dt>
              <dd className="text-ink">{formatRs(total)}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-muted">Delivery</dt>
              <dd className="text-ink">Free</dd>
            </div>
            <div className="flex justify-between border-t border-line pt-2 text-base font-semibold">
              <dt className="text-ink">Total</dt>
              <dd className="text-ink">{formatRs(total)}</dd>
            </div>
          </dl>
          <p className="text-sm text-muted">Payment: cash on delivery.</p>
          {!canCheckout && (
            <Alert>
              {problems === 1 ? 'One item needs' : `${problems} items need`} your attention before
              you can check out.
            </Alert>
          )}
          {canCheckout ? (
            <Link
              to="/checkout"
              className="flex min-h-11 w-full items-center justify-center rounded-full bg-brand px-4 font-semibold text-white transition-[background-color,transform] duration-150 ease-out hover:bg-brand-dark active:scale-[0.97]
                focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
            >
              Checkout
            </Link>
          ) : (
            <Button className="w-full" disabled>
              Checkout
            </Button>
          )}
          <Link to="/shop" className="block text-center text-sm text-brand hover:underline">
            Continue shopping
          </Link>
        </Card>
      </div>

      <ConfirmDialog
        open={confirmClear}
        title="Empty your cart?"
        confirmLabel="Empty cart"
        danger
        loading={clear.isPending}
        error={clear.error?.message}
        onConfirm={() => clear.mutate()}
        onCancel={() => setConfirmClear(false)}
      >
        All {items.length} item{items.length === 1 ? '' : 's'} will be removed.
      </ConfirmDialog>
    </div>
  );
}

function CartLine({ item }) {
  const update = useCartMutation((quantity) => updateCartItem(item.cart_item_id, quantity));
  const remove = useCartMutation(() => removeCartItem(item.cart_item_id));
  const step = stepFor(item.unit);
  // The most that can be bought now, in whole steps (e.g. 2.1 kg left -> 2 kg).
  const available = Math.floor(Number(item.stock_qty) / step + 1e-9) * step;
  const tooMuch = item.problem === 'INSUFFICIENT_STOCK';
  const blocked =
    item.problem === 'INACTIVE' || item.problem === 'OUT_OF_STOCK' || (tooMuch && available < step); // less than one step left: can only be removed
  const problem =
    tooMuch && available < step ? 'Out of stock. Please remove it.' : problemText(item);
  const error = update.error?.message ?? remove.error?.message;

  // Above the stock, "-" goes straight to what is available; one step down would still be
  // too much and the server would refuse it.
  const change = (quantity) =>
    update.mutate(tooMuch && quantity < Number(item.quantity) ? available : quantity);

  return (
    <li
      className={`flex gap-4 rounded-card border bg-surface p-3 shadow-card sm:p-4 ${
        problem ? 'border-danger/40' : 'border-transparent'
      }`}
    >
      <Link
        to={`/product/${item.product_id}`}
        className="shrink-0 self-start rounded-input focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
        style={{ backgroundColor: toneFor(item).soft }}
      >
        <ProductImage
          src={item.image_url}
          alt={item.product_name}
          className={`h-20 w-20 p-1.5 sm:h-24 sm:w-24 ${blocked ? 'opacity-50 grayscale' : ''}`}
        />
      </Link>
      <div className="flex min-w-0 flex-1 flex-col gap-2">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <Link
              to={`/product/${item.product_id}`}
              className="font-display text-xl text-ink hover:text-brand-dark"
            >
              {item.product_name}
            </Link>
            <Price price={item.price} unit={item.unit} className="text-sm" />
          </div>
          <p className="font-semibold text-ink">
            <span className="sr-only">Line total </span>
            {formatRs(item.line_total)}
          </p>
        </div>
        {problem && (
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-medium text-danger" role="status">
              {problem}
            </p>
            {tooMuch && !blocked && (
              <Button
                variant="secondary"
                className="min-h-9 px-3 text-sm"
                loading={update.isPending}
                onClick={() => update.mutate(available)}
              >
                Change to {formatQty(available, item.unit)}
              </Button>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-2">
          {blocked ? (
            <span className="text-sm text-muted">{formatQty(item.quantity, item.unit)}</span>
          ) : (
            <QuantityStepper
              value={Number(item.quantity)}
              onChange={change}
              unit={item.unit}
              max={Math.max(Number(item.stock_qty), Number(item.quantity))}
              disabled={update.isPending}
              moreDisabled={Number(item.quantity) >= Number(item.stock_qty)}
            />
          )}
          <Button
            variant="ghost"
            className="px-3 text-sm text-danger"
            loading={remove.isPending}
            onClick={() => remove.mutate()}
            aria-label={`Remove ${item.product_name}`}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" /> Remove
          </Button>
        </div>
        {error && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </div>
    </li>
  );
}
