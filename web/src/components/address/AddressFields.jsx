// The address inputs (spec 12.3 AddressForm), shared by the profile page and checkout so both
// follow the same rules (BR1, zod schema from shared/). Use inside a react-hook-form form:
//   <AddressFields register={register} errors={errors} watch={watch} />
// HOSTEL shows hostel, block/wing and room; HOME shows house no, street/area and city.
import { useQuery } from '@tanstack/react-query';
import { getHostels } from '../../api/me.js';
import { Input, Select } from '../ui/Input.jsx';

const GROUP = { MALE: 'Boys hostels', FEMALE: 'Girls hostels' };

function TypeChoice({ register, value }) {
  const option = (type, label) => (
    <label
      className={`flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-input border px-3 text-sm font-medium
        focus-within:ring-2 focus-within:ring-brand ${
          value === type
            ? 'border-brand bg-brand-soft text-brand-dark'
            : 'border-line bg-surface text-ink'
        }`}
    >
      <input type="radio" value={type} className="sr-only" {...register('address_type')} />
      {label}
    </label>
  );
  return (
    <fieldset>
      <legend className="text-sm font-medium text-ink">Deliver to</legend>
      <div className="mt-1 flex gap-2">
        {option('HOSTEL', 'NUST hostel')}
        {option('HOME', 'Home / other')}
      </div>
    </fieldset>
  );
}

export function AddressFields({ register, errors, watch }) {
  const type = watch('address_type');
  const hostels = useQuery({ queryKey: ['catalog', 'hostels'], queryFn: getHostels });
  const groups = Object.entries(GROUP).map(([gender, label]) => ({
    label,
    items: (hostels.data ?? []).filter((h) => h.gender_type === gender),
  }));

  return (
    <div className="space-y-4">
      <TypeChoice register={register} value={type} />

      {type === 'HOSTEL' ? (
        <div className="grid gap-4 sm:grid-cols-3">
          <Select label="Hostel" error={errors.hostel_id?.message} {...register('hostel_id')}>
            <option value="">Select a hostel</option>
            {groups.map(
              (g) =>
                g.items.length > 0 && (
                  <optgroup key={g.label} label={g.label}>
                    {g.items.map((h) => (
                      <option key={h.hostel_id} value={h.hostel_id}>
                        {h.hostel_name}
                      </option>
                    ))}
                  </optgroup>
                )
            )}
          </Select>
          <Input
            label="Block / wing (optional)"
            error={errors.block_or_wing?.message}
            {...register('block_or_wing')}
          />
          <Input label="Room no" error={errors.room_no?.message} {...register('room_no')} />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <Input label="House no" error={errors.house_no?.message} {...register('house_no')} />
          <Input
            label="Street / area"
            placeholder="e.g. Street 4, G-11/2"
            error={errors.street_area?.message}
            {...register('street_area')}
          />
          <Input label="City" error={errors.city?.message} {...register('city')} />
        </div>
      )}

      <Input
        label="Landmark (optional)"
        placeholder="e.g. Near the main gate"
        error={errors.landmark?.message}
        {...register('landmark')}
      />
    </div>
  );
}

export const ADDRESS_FIELD_NAMES = [
  'address_type',
  'hostel_id',
  'block_or_wing',
  'room_no',
  'house_no',
  'street_area',
  'city',
  'landmark',
];
