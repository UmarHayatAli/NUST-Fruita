// One product in the shop grid (spec 12.3): picture, name, price per unit, stock, rating.
// The whole card is one link to the product page.
import { Link } from 'react-router-dom';
import { Price } from './Price.jsx';
import { ProductImage } from './ProductImage.jsx';
import { Rating } from './Rating.jsx';
import { StockBadge } from './StockBadge.jsx';

export function ProductCard({ product }) {
  const out = product.stock_status === 'OUT';
  return (
    <Link
      to={`/product/${product.product_id}`}
      className="group flex flex-col overflow-hidden rounded-card border border-line bg-surface shadow-card
        transition-shadow hover:shadow-modal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand"
    >
      <div className="relative">
        <ProductImage
          src={product.image_url}
          alt={product.product_name}
          className={`aspect-square w-full ${out ? 'opacity-60' : ''}`}
        />
        {product.is_featured && (
          <span className="absolute left-2 top-2 rounded-full bg-accent px-2 py-0.5 text-xs font-semibold text-ink">
            Featured
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 p-3">
        <h2 className="font-heading text-base font-semibold text-ink group-hover:text-brand-dark">
          {product.product_name}
        </h2>
        <Price price={product.price} unit={product.unit} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-1">
          <StockBadge status={product.stock_status} left={product.stock_left} unit={product.unit} />
          <Rating avg={product.avg_rating} count={product.review_count} />
        </div>
      </div>
    </Link>
  );
}
