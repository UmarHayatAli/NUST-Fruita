// /profile (F03, F05, spec 12.2): the customer's name and phone (email read-only), a link to
// change the password, and saved addresses: add, edit, delete, make default. A saved address
// is never used silently; checkout only fills its form when the customer asks (F15).
import { addressCreateSchema, profileSchema } from '@fruita/shared';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MapPin, Plus, Star } from 'lucide-react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import {
  createAddress,
  deleteAddress,
  getAddresses,
  setDefaultAddress,
  updateAddress,
  updateProfile,
} from '../../api/me.js';
import { useAuth } from '../../auth/AuthProvider.jsx';
import { ADDRESS_FIELD_NAMES, AddressFields } from '../../components/address/AddressFields.jsx';
import { addressLine, addressToForm } from '../../components/address/addressText.js';
import { applyServerError } from '../../components/formErrors.js';
import { Alert } from '../../components/ui/Alert.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';

const ADDRESSES = ['me', 'addresses'];

export default function Profile() {
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <h1 className="font-heading text-3xl font-bold text-ink">Profile</h1>
      <Details />
      <Addresses />
    </div>
  );
}

function Details() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [saved, setSaved] = useState(false);
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting, dirtyFields },
  } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: user.full_name, phone: user.phone },
  });

  const onSubmit = async (values) => {
    setSaved(false);
    setFormError(null);
    const changed = Object.fromEntries(Object.keys(dirtyFields).map((k) => [k, values[k]]));
    if (Object.keys(changed).length === 0) return setSaved(true);
    try {
      const updated = await updateProfile(changed);
      queryClient.setQueryData(['auth', 'me'], updated);
      reset({ full_name: updated.full_name, phone: updated.phone });
      setSaved(true);
    } catch (err) {
      setFormError(applyServerError(err, setError, ['full_name', 'phone']));
    }
  };

  return (
    <Card>
      <form onSubmit={handleSubmit(onSubmit)} noValidate className="space-y-4">
        <h2 className="font-heading text-lg font-bold text-ink">Your details</h2>
        <Alert>{formError}</Alert>
        {saved && <Alert type="success">Saved.</Alert>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label="Full name"
            autoComplete="name"
            error={errors.full_name?.message}
            {...register('full_name')}
          />
          <Input
            label="Phone"
            type="tel"
            autoComplete="tel"
            error={errors.phone?.message}
            {...register('phone')}
          />
        </div>
        <Input
          label="Email"
          value={user.email}
          readOnly
          disabled
          hint="Your email is your login and cannot be changed."
        />
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" loading={isSubmitting}>
            Save
          </Button>
          <Link to="/change-password" className="text-sm font-medium text-brand hover:underline">
            Change password
          </Link>
        </div>
      </form>
    </Card>
  );
}

function Addresses() {
  const queryClient = useQueryClient();
  const addresses = useQuery({ queryKey: ADDRESSES, queryFn: getAddresses });
  const [editing, setEditing] = useState(null); // null, 'new', or an address
  const [toDelete, setToDelete] = useState(null);
  const refresh = () => queryClient.invalidateQueries({ queryKey: ADDRESSES });

  const makeDefault = useMutation({ mutationFn: setDefaultAddress, onSuccess: refresh });
  const remove = useMutation({
    mutationFn: () => deleteAddress(toDelete.address_id),
    onSuccess: () => {
      refresh();
      setToDelete(null);
    },
  });

  return (
    <Card className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-heading text-lg font-bold text-ink">Saved addresses</h2>
        {editing === null && (
          <Button variant="secondary" onClick={() => setEditing('new')}>
            <Plus className="h-4 w-4" aria-hidden="true" /> Add address
          </Button>
        )}
      </div>
      <p className="text-sm text-muted">
        At checkout you can fill the address form from these with one tap.
      </p>

      {editing === 'new' && (
        <AddressForm
          onDone={() => {
            setEditing(null);
            refresh();
          }}
          onCancel={() => setEditing(null)}
        />
      )}
      <Alert>{makeDefault.error?.message}</Alert>

      {addresses.isPending ? (
        <Skeleton className="h-20 w-full" />
      ) : addresses.isError ? (
        <Alert>{addresses.error.message}</Alert>
      ) : addresses.data.length === 0 ? (
        editing === null && (
          <p className="flex items-center gap-2 text-muted">
            <MapPin className="h-4 w-4" aria-hidden="true" /> No saved addresses yet.
          </p>
        )
      ) : (
        <ul className="space-y-3">
          {addresses.data.map((a) =>
            editing?.address_id === a.address_id ? (
              <li key={a.address_id}>
                <AddressForm
                  address={a}
                  onDone={() => {
                    setEditing(null);
                    refresh();
                  }}
                  onCancel={() => setEditing(null)}
                />
              </li>
            ) : (
              <li
                key={a.address_id}
                className="flex flex-wrap items-start justify-between gap-3 rounded-card border border-line p-4"
              >
                <div>
                  <p className="font-medium text-ink">
                    {addressLine(a)}
                    {a.is_default && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-brand-soft px-2 py-0.5 text-xs font-medium text-brand-dark">
                        <Star className="h-3 w-3" aria-hidden="true" /> Default
                      </span>
                    )}
                  </p>
                  {a.landmark && <p className="text-sm text-muted">Landmark: {a.landmark}</p>}
                </div>
                <div className="flex flex-wrap gap-1">
                  {!a.is_default && (
                    <Button
                      variant="ghost"
                      className="px-3 text-sm"
                      loading={makeDefault.isPending && makeDefault.variables === a.address_id}
                      onClick={() => makeDefault.mutate(a.address_id)}
                    >
                      Make default
                    </Button>
                  )}
                  <Button variant="ghost" className="px-3 text-sm" onClick={() => setEditing(a)}>
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    className="px-3 text-sm text-danger"
                    onClick={() => setToDelete(a)}
                  >
                    Delete
                  </Button>
                </div>
              </li>
            )
          )}
        </ul>
      )}

      <ConfirmDialog
        open={Boolean(toDelete)}
        title="Delete this address?"
        confirmLabel="Delete"
        danger
        loading={remove.isPending}
        error={remove.error?.message}
        onConfirm={() => remove.mutate()}
        onCancel={() => {
          remove.reset();
          setToDelete(null);
        }}
      >
        {toDelete && addressLine(toDelete)}. Orders you already placed keep their address.
      </ConfirmDialog>
    </Card>
  );
}

// Add or edit one saved address.
function AddressForm({ address, onDone, onCancel }) {
  const [formError, setFormError] = useState(null);
  const {
    register,
    handleSubmit,
    watch,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(addressCreateSchema),
    defaultValues: { ...addressToForm(address), is_default: address?.is_default ?? false },
  });

  const onSubmit = async (values) => {
    setFormError(null);
    try {
      if (address) await updateAddress(address.address_id, values);
      else await createAddress(values);
      onDone();
    } catch (err) {
      setFormError(applyServerError(err, setError, ADDRESS_FIELD_NAMES));
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      noValidate
      className="space-y-4 rounded-card border border-brand/30 bg-brand-soft/30 p-4"
      aria-label={address ? 'Edit address' : 'New address'}
    >
      <Alert>{formError}</Alert>
      <AddressFields register={register} errors={errors} watch={watch} />
      {!address?.is_default && (
        <label className="flex min-h-11 items-center gap-2 text-ink">
          <input type="checkbox" className="h-5 w-5" {...register('is_default')} />
          Make this my default address
        </label>
      )}
      <div className="flex gap-3">
        <Button type="submit" loading={isSubmitting}>
          {address ? 'Save address' : 'Add address'}
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
