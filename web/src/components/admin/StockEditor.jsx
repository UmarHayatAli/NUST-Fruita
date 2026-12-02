// Stock controls (F41, spec 12.2 "stock (inline adjust)").
//   <StockEditor compact />  in the products table: type the new amount, press Save.
//   <StockEditor />          on the edit page: also "Received new stock: + __ Add".
// "Add" sends adjust_by, which the server applies in one statement, so it never overwrites
// a change made by someone else in the meantime.
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useEffect, useId, useState } from 'react';
import { updateStock } from '../../api/admin.js';
import { unitLabel } from '../catalog/format.js';
import { Button } from '../ui/Button.jsx';

const inputClass = `min-h-11 w-24 rounded-input border border-line bg-surface px-2 text-right text-ink
  focus:outline-none focus:ring-2 focus:ring-brand`;

export function StockEditor({ product, compact = false }) {
  const queryClient = useQueryClient();
  const setId = useId();
  const addId = useId();
  const current = Number(product.stock_qty);
  const [value, setValue] = useState(String(current));
  const [add, setAdd] = useState('');
  const [error, setError] = useState('');

  // When the stock changes on the server (after a save), show the new amount.
  useEffect(() => setValue(String(Number(product.stock_qty))), [product.stock_qty]);

  const save = useMutation({
    mutationFn: (body) => updateStock(product.product_id, body),
    onSuccess: (updated) => {
      setError('');
      setAdd('');
      queryClient.setQueryData(['admin', 'product', String(product.product_id)], updated);
      queryClient.invalidateQueries({ queryKey: ['admin', 'products'] });
      queryClient.invalidateQueries({ queryKey: ['catalog'] });
    },
    onError: (err) => setError(err.message),
  });

  const changed = value !== '' && Number(value) !== current;
  const step = product.unit === 'KG' ? '0.25' : '1';
  const unit = unitLabel(product.unit);

  return (
    <div className="space-y-2">
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (changed) save.mutate({ stock_qty: Number(value) });
        }}
      >
        <label htmlFor={setId} className={compact ? 'sr-only' : 'text-sm text-ink'}>
          {compact ? `Stock of ${product.product_name}` : 'Stock now'}
        </label>
        <input
          id={setId}
          type="number"
          min="0"
          step="0.01"
          inputMode="decimal"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className={inputClass}
        />
        <span className="text-sm text-muted">{unit}</span>
        {(changed || !compact) && (
          <Button
            type="submit"
            variant={compact ? 'primary' : 'secondary'}
            disabled={!changed}
            loading={save.isPending && save.variables?.stock_qty !== undefined}
            className={compact ? 'min-h-9 px-3 text-sm' : ''}
          >
            Save
          </Button>
        )}
      </form>

      {!compact && (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            if (add !== '' && Number(add) !== 0) save.mutate({ adjust_by: Number(add) });
          }}
        >
          <label htmlFor={addId} className="text-sm text-ink">
            Received / removed
          </label>
          <input
            id={addId}
            type="number"
            step={step}
            inputMode="decimal"
            placeholder="+10"
            value={add}
            onChange={(e) => setAdd(e.target.value)}
            className={inputClass}
          />
          <span className="text-sm text-muted">{unit}</span>
          <Button
            type="submit"
            variant="secondary"
            disabled={add === '' || Number(add) === 0}
            loading={save.isPending && save.variables?.adjust_by !== undefined}
          >
            Add
          </Button>
        </form>
      )}

      {error && (
        <p className="text-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
