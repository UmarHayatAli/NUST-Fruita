// /wishlist (F12, spec 12.2): the saved fruits with Add to cart and Remove.
import { Heart, ShoppingBasket } from 'lucide-react';
import { Link } from 'react-router-dom';
import { addToCart, useCartMutation } from '../../api/cart.js';
import { useSaveWish, useWishlist } from '../../api/wishlist.js';
import { formatQty, stepFor } from '../../components/catalog/format.js';
import { ProductCard } from '../../components/catalog/ProductCard.jsx';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

export default function Wishlist() {
  const wishlist = useWishlist();
  if (wishlist.isPending) return <Skeleton className="h-64 w-full" />;
  if (wishlist.isError) {
    return (
      <div className="space-y-3">
        <Alert>{wishlist.error.message}</Alert>
        <Button variant="secondary" onClick={() => wishlist.refetch()}>
          Try again
        </Button>
      </div>
    );
  }
  if (wishlist.data.length === 0) {
    return (
      <EmptyState
        display
        icon={Heart}
        title="Your wishlist is empty"
        action={
          <Link to="/shop" className="font-medium text-brand hover:underline">
            Browse fruit
          </Link>
        }
      >
        Press the heart on a fruit to save it here.
      </EmptyState>
    );
  }
  return (
    <div className="space-y-5">
      <h1 className="font-display text-page text-ink">Wishlist</h1>
      <ul aria-label="Saved fruits" className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {wishlist.data.map((p) => (
          <WishItem key={p.product_id} product={p} />
        ))}
      </ul>
    </div>
  );
}

function WishItem({ product: p }) {
  const save = useSaveWish();
  const amount = stepFor(p.unit);
  const add = useCartMutation(() => addToCart(p.product_id, amount));
  const error = add.error?.message ?? save.error?.message;
  return (
    <li className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-1 flex-col [&>a]:flex-1">
        <ProductCard product={p} />
      </div>
      {p.is_active ? (
        <Button
          className="px-2 text-sm"
          aria-label={`Add ${p.product_name} to cart`}
          disabled={p.stock_status === 'OUT'}
          loading={add.isPending}
          onClick={() => add.mutate()}
        >
          <ShoppingBasket className="h-4 w-4" aria-hidden="true" /> Add to cart
        </Button>
      ) : (
        <p className="text-sm font-medium text-danger">No longer sold.</p>
      )}
      <Button
        variant="ghost"
        className="px-2 text-sm text-danger"
        aria-label={`Remove ${p.product_name}`}
        loading={save.isPending}
        onClick={() => save.mutate({ id: p.product_id, saved: false })}
      >
        Remove
      </Button>
      {add.isSuccess && (
        <p role="status" className="text-sm text-success">
          Added {formatQty(amount, p.unit)}.
        </p>
      )}
      <Alert>{error}</Alert>
    </li>
  );
}
