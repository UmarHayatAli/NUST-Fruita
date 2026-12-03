// /product/:id (F08, F38, spec 12.2): picture, name, price per unit, stock, origin, health tip
// in a highlighted box, quantity stepper, Add to cart (guests go to login first), wishlist
// heart, rating summary and the reviews list.
import { useQuery } from '@tanstack/react-query';
import { Heart, Leaf, MapPin, PackageX, ShoppingBasket } from 'lucide-react';
import { useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { addToCart, useCart, useCartMutation } from '../../api/cart.js';
import { getProduct, getReviews } from '../../api/catalog.js';
import { useSaveWish, useWishlist } from '../../api/wishlist.js';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { formatQty, stepFor } from '../../components/catalog/format.js';
import { Pagination } from '../../components/catalog/Pagination.jsx';
import { Price } from '../../components/catalog/Price.jsx';
import { ProductImage } from '../../components/catalog/ProductImage.jsx';
import { QuantityStepper } from '../../components/catalog/QuantityStepper.jsx';
import { Rating, Stars } from '../../components/catalog/Rating.jsx';
import { StockBadge } from '../../components/catalog/StockBadge.jsx';
import { toneFor } from '../../components/catalog/tones.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { EmptyState } from '../../components/ui/EmptyState.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

function DetailSkeleton() {
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-14" role="status" aria-label="Loading fruit">
      <Skeleton className="aspect-square w-full rounded-hero" />
      <div className="space-y-4">
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-10 w-2/3" />
        <Skeleton className="h-6 w-1/4" />
        <Skeleton className="h-24 w-full" />
        <Skeleton className="h-11 w-1/2" />
      </div>
    </div>
  );
}

function NotFoundFruit() {
  return (
    <EmptyState
      display
      icon={PackageX}
      title="Fruit not found"
      action={
        <Link to="/shop" className="font-medium text-brand underline-offset-2 hover:underline">
          Back to the shop
        </Link>
      }
    >
      This fruit is not in the shop any more, or the link is wrong.
    </EmptyState>
  );
}

export default function ProductDetail() {
  const { id } = useParams();
  const validId = /^\d+$/.test(id);
  const product = useQuery({
    queryKey: ['catalog', 'product', id],
    queryFn: () => getProduct(id),
    enabled: validId,
    retry: (count, err) => err.status !== 404 && count < 2,
  });

  if (!validId || product.error?.status === 404) return <NotFoundFruit />;
  if (product.isPending) return <DetailSkeleton />;
  if (product.isError) {
    return (
      <div className="space-y-3">
        <Alert>{product.error.message}</Alert>
        <Button variant="secondary" onClick={() => product.refetch()}>
          Try again
        </Button>
      </div>
    );
  }

  const p = product.data;
  const tone = toneFor(p);
  return (
    <div className="space-y-20">
      <div className="grid gap-8 md:grid-cols-2 md:gap-14 lg:gap-20">
        <div
          className="overflow-hidden rounded-hero md:sticky md:top-24 md:self-start"
          style={{ backgroundColor: tone.soft }}
        >
          <ProductImage
            src={p.image_url}
            alt={p.product_name}
            eager
            className="aspect-square w-full p-[8%] motion-safe:animate-fruit-in"
          />
        </div>

        <div className="space-y-6 md:py-4">
          <nav aria-label="Breadcrumb" className="text-sm text-muted">
            <Link to="/shop" className="link-draw hover:text-ink">
              Shop
            </Link>
            <span aria-hidden="true"> / </span>
            <Link to={`/shop?category_id=${p.category_id}`} className="link-draw hover:text-ink">
              {p.category_name}
            </Link>
          </nav>

          <div>
            <h1 className="font-display text-[clamp(2.75rem,2rem+2.6vw,4.5rem)] leading-none text-ink">
              {p.product_name}
            </h1>
            <Rating avg={p.avg_rating} count={p.review_count} className="mt-3" />
          </div>

          <Price price={p.price} unit={p.unit} className="text-2xl" />

          <div className="flex flex-wrap items-center gap-3">
            <StockBadge status={p.stock_status} left={p.stock_left} unit={p.unit} />
            {p.origin && (
              <span className="flex items-center gap-1 text-sm text-muted">
                <MapPin className="h-4 w-4" aria-hidden="true" /> From {p.origin}
              </span>
            )}
          </div>

          {p.description && (
            <p className="max-w-prose text-lg leading-relaxed text-ink">{p.description}</p>
          )}

          {p.health_tip && (
            <aside className="flex gap-3 rounded-card p-5" style={{ backgroundColor: tone.soft }}>
              <Leaf className="mt-0.5 h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
              <div>
                <p className="text-sm font-semibold text-ink">Health tip</p>
                <p className="text-sm text-ink">{p.health_tip}</p>
              </div>
            </aside>
          )}

          <BuyBox product={p} />
        </div>
      </div>

      <Reviews productId={p.product_id} count={p.review_count} avg={p.avg_rating} />
    </div>
  );
}

// Quantity, Add to cart and the wishlist heart. Guests are sent to log in first and come back
// here afterwards. The stepper cannot go above what is left after the customer's own cart
// (F14); the server checks the same.
function BuyBox({ product }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const cart = useCart();
  const [qty, setQty] = useState(stepFor(product.unit));
  const wishlist = useWishlist();
  const wish = useSaveWish();
  const add = useCartMutation((amount) => addToCart(product.product_id, amount), {
    onSuccess: () => setQty(stepFor(product.unit)),
  });

  const out = product.stock_status === 'OUT';
  const isStaff = user && user.role !== 'CUSTOMER';
  const inCart = Number(
    cart.data?.items.find((i) => i.product_id === product.product_id)?.quantity ?? 0
  );
  const left = Math.max(0, Number(product.stock_qty) - inCart);
  const saved = Boolean(wishlist.data?.some((p) => p.product_id === product.product_id));
  const goLogin = () =>
    navigate(`/login?next=${encodeURIComponent(location.pathname + location.search)}`);

  function addClicked() {
    if (!user) return goLogin();
    add.mutate(qty);
  }
  function toggleWishlist() {
    if (!user) return goLogin();
    wish.mutate({ id: product.product_id, saved: !saved });
  }

  if (isStaff) {
    return <Alert type="info">Only customer accounts can buy. You are logged in as staff.</Alert>;
  }

  return (
    <div className="space-y-4 border-t border-ink/10 pt-6">
      {out ? (
        <p className="font-medium text-muted">Out of stock for now. Please check back soon.</p>
      ) : user && left < stepFor(product.unit) ? (
        <p className="font-medium text-muted">
          You already have all that is left ({formatQty(inCart, product.unit)}) in your cart.
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          <QuantityStepper
            value={qty}
            onChange={setQty}
            unit={product.unit}
            max={user ? left : product.stock_qty}
          />
          <Button
            size="lg"
            onClick={addClicked}
            loading={add.isPending}
            className="flex-1 sm:flex-none"
          >
            <ShoppingBasket className="h-5 w-5" aria-hidden="true" />
            Add to cart
          </Button>
        </div>
      )}
      {inCart > 0 && (
        <p className="text-sm text-muted">
          In your cart: {formatQty(inCart, product.unit)}.{' '}
          <Link to="/cart" className="font-medium text-brand hover:underline">
            View cart
          </Link>
        </p>
      )}
      {add.isSuccess && (
        <Alert type="success">Added {formatQty(add.variables, product.unit)} to your cart.</Alert>
      )}
      <Alert>{add.error?.message}</Alert>
      <Button
        variant="secondary"
        aria-pressed={saved}
        disabled={Boolean(user) && !wishlist.data}
        loading={wish.isPending}
        onClick={toggleWishlist}
      >
        <Heart className={`h-5 w-5 text-berry ${saved ? 'fill-berry' : ''}`} aria-hidden="true" />
        {saved ? 'Saved to wishlist' : 'Save to wishlist'}
      </Button>
      <Alert>{wish.error?.message}</Alert>
      {!user && (
        <p className="text-sm text-muted">You will be asked to log in or create an account.</p>
      )}
    </div>
  );
}

function Reviews({ productId, count, avg }) {
  const [page, setPage] = useState(1);
  const reviews = useQuery({
    queryKey: ['catalog', 'reviews', productId, page],
    queryFn: () => getReviews(productId, page),
    enabled: count > 0,
  });

  return (
    <section aria-labelledby="reviews-title" className="space-y-4">
      <div className="flex flex-wrap items-baseline gap-3">
        <h2 id="reviews-title" className="font-display text-4xl text-ink">
          Reviews
        </h2>
        <Rating avg={avg} count={count} />
      </div>

      {count === 0 ? (
        <p className="text-muted">
          No reviews yet. Customers can review a fruit after it is delivered to them.
        </p>
      ) : reviews.isPending ? (
        <div className="space-y-3" role="status" aria-label="Loading reviews">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      ) : reviews.isError ? (
        <Alert>{reviews.error.message}</Alert>
      ) : (
        <>
          <ul className="space-y-3">
            {reviews.data.data.map((r) => (
              <li key={r.review_id} className="rounded-card bg-surface p-5 shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stars rating={r.rating} />
                  <span className="text-sm text-muted">
                    {r.reviewer_first_name} ·{' '}
                    {new Date(r.created_at).toLocaleDateString('en-PK', { dateStyle: 'medium' })}
                  </span>
                </div>
                {r.comment && <p className="mt-2 text-ink">{r.comment}</p>}
              </li>
            ))}
          </ul>
          <Pagination
            page={reviews.data.page}
            pageSize={reviews.data.page_size}
            total={reviews.data.total}
            onPage={setPage}
          />
        </>
      )}
    </section>
  );
}
