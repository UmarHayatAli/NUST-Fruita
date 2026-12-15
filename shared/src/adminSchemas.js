// zod schemas for the admin's management screens (F04, F44, F46, F48, spec 10.9).
import { z } from 'zod';
import { GENDER_TYPES, ROLES, USER_STATUSES } from './constants.js';
import {
  dateSchema,
  emailSchema,
  pageQuerySchema,
  passwordSchema,
  phoneSchema,
  registerSchema,
} from './schemas.js';

const fullName = registerSchema.shape.full_name;
const vehicleType = z
  .string()
  .trim()
  .max(30, 'At most 30 characters')
  .nullable()
  .optional()
  .transform((value) => (value === undefined ? undefined : value || null));
const atLeastOne = [
  (data) => Object.values(data).some((value) => value !== undefined),
  'Change at least one field',
];

// POST /api/admin/riders
export const riderCreateSchema = z.object({
  full_name: fullName,
  email: emailSchema,
  phone: phoneSchema,
  vehicle_type: vehicleType,
  temp_password: passwordSchema,
});

// PATCH /api/admin/riders/:id
export const riderUpdateSchema = z
  .object({
    full_name: fullName.optional(),
    phone: phoneSchema.optional(),
    vehicle_type: vehicleType,
  })
  .refine(...atLeastOne);

// GET /api/admin/users
export const adminUserQuerySchema = pageQuerySchema.extend({
  role: z.enum(ROLES).optional(),
  status: z.enum(USER_STATUSES).optional(),
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => value || undefined),
});

// POST /api/admin/users/:id/block
export const blockUserSchema = z.object({
  reason: z
    .string({ required_error: 'Give a reason' })
    .trim()
    .min(5, 'Give a reason of at least 5 characters')
    .max(200, 'At most 200 characters'),
});

// POST /api/admin/users/:id/reset-password: without a password the server generates one.
export const resetPasswordSchema = z.object({ temp_password: passwordSchema.optional() });

// POST and PATCH /api/admin/hostels
const hostelFields = {
  hostel_name: z.string().trim().min(2, 'At least 2 characters').max(80),
  gender_type: z.enum(GENDER_TYPES, { message: 'Choose boys or girls' }),
  is_active: z.boolean(),
};
export const hostelCreateSchema = z.object({
  ...hostelFields,
  is_active: hostelFields.is_active.default(true),
});
export const hostelUpdateSchema = z
  .object(hostelFields)
  .partial()
  .refine(...atLeastOne);

// Delivery slots
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use the format HH:MM');
const capacity = z.coerce
  .number({ invalid_type_error: 'Enter a number' })
  .int('Use a whole number')
  .min(1, 'At least 1 order')
  .max(1000, 'At most 1000 orders');

// POST /api/admin/slots
export const slotCreateSchema = z
  .object({ date: dateSchema, start_time: time, end_time: time, max_orders: capacity.optional() })
  .refine((d) => d.end_time > d.start_time, {
    path: ['end_time'],
    message: 'The end must be after the start',
  });

// PATCH /api/admin/slots/:id
export const slotUpdateSchema = z
  .object({ max_orders: capacity.optional(), is_active: z.boolean().optional() })
  .refine(...atLeastOne);

const monday = dateSchema.refine(
  (s) => new Date(`${s}T00:00:00Z`).getUTCDay() === 1,
  'Choose a Monday'
);

// POST /api/admin/slots/copy-week
export const copyWeekSchema = z
  .object({ from_monday: monday, to_monday: monday })
  .refine((d) => d.from_monday !== d.to_monday, {
    path: ['to_monday'],
    message: 'Choose a different week',
  });

// GET /api/admin/stats/top-products?from&to&limit
export const topProductsQuerySchema = z
  .object({
    from: dateSchema.optional(),
    to: dateSchema.optional(),
    limit: z.coerce.number().int().min(1).max(50).default(10),
  })
  .refine((d) => !d.from || !d.to || d.from <= d.to, {
    path: ['to'],
    message: '"To" must be on or after "From"',
  });

// POST /api/admin/cash/riders/:id/receive (D84): the amount the admin saw and counted. The
// database refuses it if the rider's held cash has changed since (ERR_CASH_CHANGED).
export const cashReceiveSchema = z.object({
  expected_amount: z.coerce
    .number({ invalid_type_error: 'Give the amount you counted' })
    .positive('Give the amount you counted')
    .max(99999999.99),
});
