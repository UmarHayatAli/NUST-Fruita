// One product in the shop grid (spec 12.3): the fruit on its own colour, name, price per unit,
// stock and rating. The whole card is one link to the product page. On hover the card lifts
// a little and the fruit rises (DESIGN.md, section 5).
import { Link } from 'react-router-dom';
import { Price } from './Price.jsx';
import { ProductImage } from './ProductImage.jsx';
import { Rating } from './Rating.jsx';
import { StockBadge } from './StockBadge.jsx';
import { toneFor } from './tones.js';

export function ProductCard({ product }) {
  const out = product.stock_status === 'OUT';
  return (
    <Link
      to={`/product/${product.product_id}`}
      className="group flex h-full flex-col rounded-tile bg-surface p-2 shadow-card transition-[transform,box-shadow] duration-300 ease-out
        hover:-translate-y-0.5 hover:shadow-lift focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand motion-reduce:hover:translate-y-0"
    >
      <div
        className="relative aspect-square overflow-hidden rounded-[22px]"
        style={{ backgroundColor: toneFor(product).soft }}
      >
        <ProductImage
          src={product.image_url}
          alt={product.product_name}
          className={`h-full w-full p-[9%] transition-transform duration-500 ease-out group-hover:-translate-y-1.5 group-hover:scale-[1.03]
            motion-reduce:transition-none motion-reduce:group-hover:transform-none ${out ? 'opacity-60 grayscale-[60%]' : ''}`}
        />
        {product.is_featured && (
          <span className="absolute left-3 top-3 rounded-full bg-surface px-2.5 py-1 text-xs font-semibold text-ink">
            Featured
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-1 px-2 pb-2 pt-3">
        <h2 className="font-display text-xl leading-tight text-ink md:text-[22px]">
          {product.product_name}
        </h2>
        <Price price={product.price} unit={product.unit} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-2">
          <StockBadge status={product.stock_status} left={product.stock_left} unit={product.unit} />
          <Rating avg={product.avg_rating} count={product.review_count} />
        </div>
      </div>
    </Link>
  );
}
