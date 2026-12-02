// /admin/riders (F46, spec 12.2): table with status, availability and open deliveries; create
// a rider (the temporary password is shown once); block and unblock.
import { generateTempPassword, riderCreateSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { createRider, getAdminRiders, setRiderStatus } from '../../api/admin.js';
import { BlockDialog } from '../../components/admin/BlockDialog.jsx';
import { TempPassword } from '../../components/admin/TempPassword.jsx';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { StatusBadge } from '../../components/ui/StatusBadge.jsx';

const FIELDS = ['full_name', 'email', 'phone', 'vehicle_type', 'temp_password'];

export default function Riders() {
  const queryClient = useQueryClient();
  const riders = useQuery({ queryKey: ['admin', 'riders'], queryFn: getAdminRiders });
  const [adding, setAdding] = useState(false);
  const [created, setCreated] = useState(null); // { name, password }, shown once
  const [toBlock, setToBlock] = useState(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ['admin'] });

  const status = useMutation({
    mutationFn: ({ id, ...body }) => setRiderStatus(id, body),
    onSuccess: () => {
      setToBlock(null);
      refresh();
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-heading text-3xl font-bold text-ink">Riders</h1>
        {!adding && (
          <Button onClick={() => setAdding(true)}>
            <Plus className="h-4 w-4" aria-hidden="true" /> New rider
          </Button>
        )}
      </div>
      {created && <TempPassword {...created} onClose={() => setCreated(null)} />}
      {adding && (
        <NewRider
          onCancel={() => setAdding(false)}
          onCreated={(rider) => {
            setCreated(rider);
            setAdding(false);
            refresh();
          }}
        />
      )}
      {!toBlock && <Alert>{status.error?.message}</Alert>}

      {riders.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : riders.isError ? (
        <Alert>{riders.error.message}</Alert>
      ) : (
        <div className="relative overflow-x-auto rounded-card border border-line bg-surface shadow-card">
          <table className="w-full min-w-[760px] text-left text-sm">
            <thead className="border-b border-line bg-canvas text-xs uppercase tracking-wide text-muted">
              <tr>
                {['Rider', 'Phone', 'Vehicle', 'Status', 'Available', 'Open deliveries', ''].map(
                  (h, i) => (
                    <th key={i} scope="col" className="px-3 py-3">
                      {h || <span className="sr-only">Actions</span>}
                    </th>
                  )
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {riders.data.map((r) => (
                <tr key={r.rider_id}>
                  <td className="px-3 py-2">
                    <span className="block font-medium text-ink">{r.full_name}</span>
                    <span className="block text-xs text-muted">{r.email}</span>
                  </td>
                  <td className="px-3 py-2 text-ink">{r.phone}</td>
                  <td className="px-3 py-2 text-ink">{r.vehicle_type ?? '—'}</td>
                  <td className="px-3 py-2">
                    <StatusBadge status={r.status} />
                    {r.blocked_reason && (
                      <span className="block text-xs text-muted">{r.blocked_reason}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-ink">{r.is_available ? 'Yes' : 'Off duty'}</td>
                  <td className="px-3 py-2 text-ink">{r.open_deliveries}</td>
                  <td className="px-3 py-2 text-right">
                    {r.status === 'ACTIVE' ? (
                      <Button
                        variant="ghost"
                        className="px-3 text-sm text-danger"
                        aria-label={`Block ${r.full_name}`}
                        onClick={() => {
                          status.reset();
                          setToBlock(r);
                        }}
                      >
                        Block
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        className="px-3 text-sm"
                        aria-label={`Unblock ${r.full_name}`}
                        loading={status.isPending && status.variables?.id === r.rider_id}
                        onClick={() => status.mutate({ id: r.rider_id, status: 'ACTIVE' })}
                      >
                        Unblock
                      </Button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <BlockDialog
        open={Boolean(toBlock)}
        name={toBlock?.full_name}
        loading={status.isPending}
        error={status.error?.message}
        onConfirm={(reason) => status.mutate({ id: toBlock.rider_id, status: 'BLOCKED', reason })}
        onCancel={() => {
          status.reset();
          setToBlock(null);
        }}
      />
    </div>
  );
}

function NewRider({ onCreated, onCancel }) {
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(riderCreateSchema),
    defaultValues: {
      full_name: '',
      email: '',
      phone: '',
      vehicle_type: 'Motorbike',
      temp_password: generateTempPassword(),
    },
  });
  const onSubmit = async (values) => {
    setFormError(null);
    try {
      const rider = await createRider(values);
      onCreated({ name: rider.full_name, password: values.temp_password });
    } catch (err) {
      setFormError(applyServerError(err, setError, FIELDS));
    }
  };
  return (
    <Card>
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        aria-label="New rider"
        className="space-y-4"
      >
        <Alert>{formError}</Alert>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input label="Full name" error={errors.full_name?.message} {...register('full_name')} />
          <Input label="Email" type="email" error={errors.email?.message} {...register('email')} />
          <Input label="Phone" type="tel" error={errors.phone?.message} {...register('phone')} />
          <Input
            label="Vehicle (optional)"
            error={errors.vehicle_type?.message}
            {...register('vehicle_type')}
          />
          <Input
            label="Temporary password"
            autoComplete="off"
            hint="The rider must change it at the first login."
            error={errors.temp_password?.message}
            {...register('temp_password')}
          />
        </div>
        <div className="flex flex-wrap gap-3">
          <Button type="submit" loading={isSubmitting}>
            Create rider
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              setValue('temp_password', generateTempPassword(), { shouldValidate: true })
            }
          >
            Generate password
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Cancel
          </Button>
        </div>
      </form>
    </Card>
  );
}
