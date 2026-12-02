// /admin/hostels (F44, spec 12.2): table with add, rename, boys/girls, active switch. Hostels
// are never deleted; switching one off pauses deliveries to it.
import { hostelCreateSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { createHostel, getAdminHostels, updateHostel } from '../../api/admin.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { Input, Select } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { Toggle } from '../../components/ui/Toggle.jsx';

const GENDER = { MALE: 'Boys', FEMALE: 'Girls' };
const genderOptions = Object.entries(GENDER).map(([value, label]) => (
  <option key={value} value={value}>
    {label}
  </option>
));

function useRefresh() {
  const queryClient = useQueryClient();
  return () => {
    queryClient.invalidateQueries({ queryKey: ['admin', 'hostels'] });
    queryClient.invalidateQueries({ queryKey: ['catalog', 'hostels'] });
  };
}

export default function Hostels() {
  const hostels = useQuery({ queryKey: ['admin', 'hostels'], queryFn: getAdminHostels });
  return (
    <div className="max-w-3xl space-y-5">
      <h1 className="font-heading text-3xl font-bold text-ink">Hostels</h1>
      <AddHostel />
      {hostels.isPending ? (
        <Skeleton className="h-64 w-full" />
      ) : hostels.isError ? (
        <Alert>{hostels.error.message}</Alert>
      ) : (
        <ul
          aria-label="Hostels"
          className="divide-y divide-line rounded-card border border-line bg-surface shadow-card"
        >
          {hostels.data.map((h) => (
            <HostelRow key={h.hostel_id} hostel={h} />
          ))}
        </ul>
      )}
    </div>
  );
}

function AddHostel() {
  const refresh = useRefresh();
  const [message, setMessage] = useState(null); // { type, text }
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(hostelCreateSchema),
    defaultValues: { hostel_name: '', gender_type: 'MALE' },
  });
  const onSubmit = async (values) => {
    setMessage(null);
    try {
      const made = await createHostel(values);
      reset({ hostel_name: '', gender_type: values.gender_type });
      setMessage({ type: 'success', text: `Added ${made.hostel_name}.` });
      refresh();
    } catch (err) {
      const text = applyServerError(err, setError, ['hostel_name', 'gender_type']);
      if (text) setMessage({ type: 'error', text });
    }
  };
  return (
    <Card>
      <form
        onSubmit={handleSubmit(onSubmit)}
        noValidate
        aria-label="Add a hostel"
        className="space-y-3"
      >
        {message && <Alert type={message.type}>{message.text}</Alert>}
        <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-start">
          <Input
            label="New hostel"
            error={errors.hostel_name?.message}
            {...register('hostel_name')}
          />
          <Select label="For" error={errors.gender_type?.message} {...register('gender_type')}>
            {genderOptions}
          </Select>
          <Button type="submit" loading={isSubmitting} className="sm:mt-6">
            Add
          </Button>
        </div>
      </form>
    </Card>
  );
}

function HostelRow({ hostel: h }) {
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(h.hostel_name);
  const [gender, setGender] = useState(h.gender_type);
  const save = useMutation({
    mutationFn: (body) => updateHostel(h.hostel_id, body),
    onSuccess: () => {
      setEditing(false);
      refresh();
    },
  });
  return (
    <li className="space-y-2 px-4 py-2">
      {editing ? (
        <form
          aria-label={`Edit ${h.hostel_name}`}
          className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end"
          onSubmit={(e) => {
            e.preventDefault();
            save.mutate({ hostel_name: name, gender_type: gender });
          }}
        >
          <Input
            label="Name"
            value={name}
            maxLength={80}
            onChange={(e) => setName(e.target.value)}
          />
          <Select label="For" value={gender} onChange={(e) => setGender(e.target.value)}>
            {genderOptions}
          </Select>
          <div className="flex gap-2">
            <Button type="submit" loading={save.isPending}>
              Save
            </Button>
            <Button
              variant="ghost"
              onClick={() => {
                setEditing(false);
                setName(h.hostel_name);
                setGender(h.gender_type);
                save.reset();
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-ink">
            <span className="font-medium">{h.hostel_name}</span>{' '}
            <span className="text-sm text-muted">{GENDER[h.gender_type]}</span>
          </p>
          <div className="flex items-center gap-3">
            <Toggle
              checked={h.is_active}
              label={`Deliveries to ${h.hostel_name}`}
              disabled={save.isPending}
              onChange={(is_active) => save.mutate({ is_active })}
            />
            <Button
              variant="ghost"
              className="px-3 text-sm"
              aria-label={`Edit ${h.hostel_name}`}
              onClick={() => setEditing(true)}
            >
              Edit
            </Button>
          </div>
        </div>
      )}
      <Alert>{save.error?.message}</Alert>
    </li>
  );
}
