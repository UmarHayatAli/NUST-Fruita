// /admin/slots (F44, spec 12.2): week view with the days as columns. Each slot shows a
// used/capacity bar, its capacity can be changed and it can be switched off. "Copy week"
// copies this week's slots to the next one. The shown week is in the URL (?week=<Monday>).
import { slotCreateSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ChevronLeft, ChevronRight, Copy, Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { copyWeek, createSlot, getAdminSlots, updateSlot } from '../../api/admin.js';
import { dayLabel, timeRange } from '../../components/checkout/slotText.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Toggle } from '../../components/ui/Toggle.jsx';

// Calendar arithmetic on "YYYY-MM-DD" text, in UTC so no time zone can shift a day.
const addDays = (date, days) => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};
const mondayOf = (date) => addDays(date, -((new Date(`${date}T00:00:00Z`).getUTCDay() + 6) % 7));
// Today in Pakistan, like the server.
const today = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date());
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s));

export default function Slots() {
  const queryClient = useQueryClient();
  const [params, setParams] = useSearchParams();
  const thisWeek = mondayOf(today());
  const asked = params.get('week');
  const monday = isDate(asked) ? mondayOf(asked) : thisWeek;
  const days = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const [adding, setAdding] = useState(false);
  const [copying, setCopying] = useState(false);
  const [notice, setNotice] = useState(null);

  const slots = useQuery({
    queryKey: ['admin', 'slots', monday],
    queryFn: () => getAdminSlots({ from: monday, to: days[6] }),
  });
  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'slots'] });
    queryClient.invalidateQueries({ queryKey: ['orders', 'slots'] });
  };
  const copy = useMutation({
    mutationFn: () => copyWeek(monday, addDays(monday, 7)),
    onSuccess: ({ created, skipped }) => {
      setNotice(`Copied ${created} slot(s) to the next week, skipped ${skipped}.`);
      setCopying(false);
      refresh();
    },
  });
  const go = (date) => {
    setNotice(null);
    setParams(date === thisWeek ? {} : { week: date });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">Delivery slots</h1>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={!slots.data?.length}
            onClick={() => setCopying(true)}
          >
            <Copy className="h-4 w-4" aria-hidden="true" /> Copy week
          </Button>
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New slot
          </Button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          aria-label="Previous week"
          onClick={() => go(addDays(monday, -7))}
        >
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <span className="min-w-40 text-center font-medium text-ink">
          {dayLabel(monday)} – {dayLabel(days[6])}
        </span>
        <Button variant="secondary" aria-label="Next week" onClick={() => go(addDays(monday, 7))}>
          <ChevronRight className="h-4 w-4" aria-hidden="true" />
        </Button>
        {monday !== thisWeek && (
          <Button variant="ghost" onClick={() => go(thisWeek)}>
            This week
          </Button>
        )}
      </div>

      {notice && <Alert type="success">{notice}</Alert>}
      {adding && (
        <NewSlot
          date={monday > today() ? monday : addDays(today(), 1)}
          onCancel={() => setAdding(false)}
          onCreated={(slot) => {
            setAdding(false);
            refresh();
            go(mondayOf(slot.date));
            setNotice(
              `Added ${dayLabel(slot.date)}, ${timeRange(slot.start_time, slot.end_time)}.`
            );
          }}
        />
      )}

      {slots.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : slots.isError ? (
        <Alert>{slots.error.message}</Alert>
      ) : (
        <div className="relative overflow-x-auto">
          <div className="grid min-w-[1120px] grid-cols-7 gap-3">
            {days.map((date) => (
              <section key={date} aria-label={dayLabel(date)} className="space-y-3">
                <h2
                  className={`rounded-input px-2 py-1 text-center text-sm font-semibold ${
                    date === today() ? 'bg-brand text-white' : 'bg-brand-soft text-brand-dark'
                  }`}
                >
                  {dayLabel(date)}
                </h2>
                {slots.data
                  .filter((s) => s.date === date)
                  .map((s) => (
                    <SlotCard key={s.slot_id} slot={s} onChanged={refresh} />
                  ))}
                {!slots.data.some((s) => s.date === date) && (
                  <p className="text-center text-sm text-muted">No slots</p>
                )}
              </section>
            ))}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={copying}
        title="Copy this week to the next week?"
        confirmLabel="Copy"
        loading={copy.isPending}
        error={copy.error?.message}
        onConfirm={() => copy.mutate()}
        onCancel={() => {
          copy.reset();
          setCopying(false);
        }}
      >
        The {slots.data?.length} slot(s) are copied to the week of {dayLabel(addDays(monday, 7))}.
        Start times that already exist there are left as they are.
      </ConfirmDialog>
    </div>
  );
}

function SlotCard({ slot: s, onChanged }) {
  const [capacity, setCapacity] = useState(String(s.max_orders));
  const save = useMutation({
    mutationFn: (body) => updateSlot(s.slot_id, body),
    onSuccess: onChanged,
  });
  const percent = Math.min(100, Math.round((s.used_count / s.max_orders) * 100));
  const label = `${dayLabel(s.date)} ${timeRange(s.start_time, s.end_time)}`;
  const changed = capacity !== '' && Number(capacity) !== s.max_orders;

  return (
    <div
      className={`space-y-2 rounded-card border border-line p-3 text-sm ${
        s.is_active && s.is_future ? 'bg-surface shadow-card' : 'bg-canvas'
      }`}
    >
      <p className="font-medium text-ink">{timeRange(s.start_time, s.end_time)}</p>
      <div
        role="progressbar"
        aria-label={`${label}: orders`}
        aria-valuenow={s.used_count}
        aria-valuemin={0}
        aria-valuemax={s.max_orders}
        className="h-2 overflow-hidden rounded-full bg-line"
      >
        <div
          className={`h-full ${percent >= 100 ? 'bg-berry' : 'bg-brand'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      <p className="text-muted">
        {s.used_count} of {s.max_orders} used
      </p>
      {s.is_future ? (
        <>
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              if (changed) save.mutate({ max_orders: Number(capacity) });
            }}
          >
            <input
              type="number"
              min="1"
              aria-label={`Capacity of ${label}`}
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
              className="min-h-11 w-16 rounded-input border border-line bg-surface px-2 text-ink focus:outline-none focus:ring-2 focus:ring-brand"
            />
            {changed && (
              <Button
                type="submit"
                variant="ghost"
                className="px-2 text-sm"
                loading={save.isPending}
              >
                Save
              </Button>
            )}
          </form>
          <Toggle
            checked={s.is_active}
            label={`Open for orders: ${label}`}
            disabled={save.isPending}
            onChange={(is_active) => save.mutate({ is_active })}
          />
        </>
      ) : (
        <p className="text-muted">Past</p>
      )}
      {save.error && (
        <p className="text-danger" role="alert">
          {save.error.message}
        </p>
      )}
    </div>
  );
}

function NewSlot({ date, onCreated, onCancel }) {
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(slotCreateSchema),
    defaultValues: { date, start_time: '10:00', end_time: '12:00', max_orders: '30' },
  });
  const onSubmit = async (values) => {
    setFormError(null);
    try {
      onCreated(await createSlot(values));
    } catch (err) {
      setFormError(
        applyServerError(err, setError, ['date', 'start_time', 'end_time', 'max_orders'])
      );
    }
  };
  return (
    <Card>
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        aria-label="New slot"
        className="space-y-4"
      >
        <Alert>{formError}</Alert>
        <div className="grid gap-4 sm:grid-cols-4">
          <Input label="Date" type="date" error={errors.date?.message} {...register('date')} />
          <Input
            label="Start"
            type="time"
            error={errors.start_time?.message}
            {...register('start_time')}
          />
          <Input
            label="End"
            type="time"
            error={errors.end_time?.message}
            {...register('end_time')}
          />
          <Input
            label="Capacity"
            type="number"
            min="1"
            error={errors.max_orders?.message}
            {...register('max_orders')}
          />
        </div>
        <div className="flex gap-3">
          <Button type="submit" loading={isSubmitting}>
            Add slot
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
