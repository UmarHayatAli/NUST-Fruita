// "Write a review" on a delivered order line (F37): 1 to 5 stars and an optional comment.
import { reviewSchema } from '@fruita/shared';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Star } from 'lucide-react';
import { useState } from 'react';
import { reviewItem } from '../../api/orders.js';
import { Alert } from '../ui/Alert.jsx';
import { Button } from '../ui/Button.jsx';
import { Textarea } from '../ui/Input.jsx';

export function ReviewItem({ item, orderId }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [error, setError] = useState(null);
  const save = useMutation({
    mutationFn: (body) => reviewItem(item.order_item_id, body),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['orders', 'detail', String(orderId)] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] }); // ratings changed
    },
  });

  if (item.review_id || save.isSuccess) {
    return <p className="text-sm text-success">Reviewed. Thank you!</p>;
  }
  if (!open) {
    return (
      <Button
        variant="secondary"
        className="px-3 text-sm"
        aria-label={`Write a review of ${item.product_name}`}
        onClick={() => setOpen(true)}
      >
        Write a review
      </Button>
    );
  }
  return (
    <form
      noValidate
      aria-label={`Review ${item.product_name}`}
      className="space-y-3 rounded-card bg-canvas p-3"
      onSubmit={(e) => {
        e.preventDefault();
        const parsed = reviewSchema.safeParse({ rating, comment });
        if (!parsed.success) return setError(parsed.error.issues[0].message);
        setError(null);
        return save.mutate(parsed.data);
      }}
    >
      <fieldset>
        <legend className="text-sm font-medium text-ink">Your rating</legend>
        <div className="flex">
          {[1, 2, 3, 4, 5].map((n) => (
            <label
              key={n}
              className="flex h-11 w-11 cursor-pointer items-center justify-center rounded-input focus-within:ring-2 focus-within:ring-brand"
            >
              <input
                type="radio"
                name={`rating-${item.order_item_id}`}
                className="sr-only"
                checked={rating === n}
                onChange={() => setRating(n)}
                aria-label={`${n} star${n === 1 ? '' : 's'}`}
              />
              <Star
                className={`h-7 w-7 ${n <= rating ? 'fill-accent text-accent' : 'text-muted'}`}
                aria-hidden="true"
              />
            </label>
          ))}
        </div>
      </fieldset>
      <Textarea
        label="Comment (optional)"
        rows={3}
        maxLength={500}
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <Alert>{error ?? save.error?.message}</Alert>
      <div className="flex gap-2">
        <Button type="submit" loading={save.isPending}>
          Send review
        </Button>
        <Button variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
