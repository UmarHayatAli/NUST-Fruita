// zod schemas shared by the server (request validation) and the web app (forms), so both
// apply exactly the same rules. Max lengths equal the column sizes (spec 11).
import { z } from 'zod';
import {
  ADDRESS_TYPES,
  ORDER_STATUSES,
  PHONE_REGEX,
  PRODUCT_SORTS,
  UNITS,
  USER_STATUSES,
  USER_TYPES,
} from './constants.js';

export const phoneSchema = z.string().trim().regex(PHONE_REGEX, 'Use 03XXXXXXXXX or +923XXXXXXXXX');

// Emails are stored lower-case (users.email), so "Ali@x.com" and "ali@x.com" are the same account.
export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email('Enter a valid email address')
  .max(120);

// F01: at least 8 characters with at least one letter and one digit.
export const passwordSchema = z
  .string()
  .min(8, 'At least 8 characters')
  .max(72, 'At most 72 characters') // bcrypt only uses the first 72 bytes
  .regex(/[A-Za-z]/, 'Must contain a letter')
  .regex(/[0-9]/, 'Must contain a digit');

// An empty optional text field counts as "not given".
const optionalText = (max) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((value) => (value ? value : undefined));

// F01. There is deliberately no "role" field: unknown fields are dropped by zod, so public
// signup can never create an admin or a rider (BR18, test T02).
export const registerSchema = z.object({
  full_name: z.string().trim().min(2, 'At least 2 characters').max(100),
  email: emailSchema,
  phone: phoneSchema,
  password: passwordSchema,
  user_type: z.enum(USER_TYPES, { message: 'Choose student, staff or external' }),
  nust_reg_no: optionalText(30),
});

// Login only checks that something was typed; the password rules apply when it is set.
export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password').max(200),
});

// F03: the new password must differ from the current one.
export const changePasswordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password').max(200),
    new_password: passwordSchema,
  })
  .refine((data) => data.new_password !== data.current_password, {
    path: ['new_password'],
    message: 'The new password must be different from the current one',
  });

// D81: a customer who forgot the password asks the shop to reset it. The phone number must be
// the one on the account too.
export const resetRequestSchema = z.object({ email: emailSchema, phone: phoneSchema });

// The secret the asking browser keeps: 32 random bytes as base64url (43 characters).
export const resetTokenSchema = z.object({
  token: z.string().regex(/^[A-Za-z0-9_-]{43}$/, 'This reset request is not valid'),
});

// ---------------------------------------------------------------------------------------
// Query strings and URL parameters arrive as text, so numbers are converted ("coerced").
// ---------------------------------------------------------------------------------------

// ":id" in a URL: a positive whole number.
export const idParamSchema = z.object({ id: z.coerce.number().int().positive() });

// ?page=1&page_size=20 (max 100), spec 6.3.
export const pageQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  page_size: z.coerce.number().int().min(1).max(100).default(20),
});

// A query-string flag: "true" or "1" means yes.
const flag = z
  .enum(['true', 'false', '1', '0'])
  .optional()
  .transform((value) => value === 'true' || value === '1');

const price = z.coerce.number().min(0).max(1_000_000).optional();

// GET /api/catalog/products (F07, F09, F10).
export const catalogQuerySchema = pageQuerySchema.extend({
  q: z
    .string()
    .trim()
    .max(100)
    .optional()
    .transform((value) => (value ? value : undefined)),
  category_id: z.coerce.number().int().positive().optional(),
  min_price: price,
  max_price: price,
  in_stock: flag,
  sort: z.enum(PRODUCT_SORTS).default('name'),
});

// ---------------------------------------------------------------------------------------
// Admin: products and categories (F41, spec 10.9). Form inputs arrive as text, so numbers
// are coerced; the API receives the same shapes as JSON.
// ---------------------------------------------------------------------------------------

const twoDecimals = (value) => Math.abs(value * 100 - Math.round(value * 100)) < 1e-6;
const numberField = (message = 'Enter a number') =>
  z.coerce.number({ invalid_type_error: message }).refine(Number.isFinite, message);

// Optional text that can also be cleared: "" or null is stored as NULL.
const clearableText = (max) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .nullable()
    .optional()
    .transform((value) => (value === undefined ? undefined : value || null));

const stockQty = numberField()
  .pipe(z.number().min(0, 'Cannot be below 0').max(99_999_999))
  .refine(twoDecimals, 'At most 2 decimal places');

const productFields = {
  product_name: z.string().trim().min(2, 'At least 2 characters').max(100),
  category_id: numberField('Choose a category').pipe(
    z.number().int().positive('Choose a category')
  ),
  unit: z.enum(UNITS, { message: 'Choose a unit' }),
  price: numberField()
    .pipe(z.number().positive('Must be more than 0').max(1_000_000, 'At most Rs 1,000,000'))
    .refine(twoDecimals, 'At most 2 decimal places'),
  low_stock_threshold: numberField().pipe(
    z.number().int('Use a whole number').min(0, 'Cannot be below 0').max(100_000)
  ),
  description: clearableText(2000),
  health_tip: clearableText(255),
  origin: clearableText(60),
  is_featured: z.boolean(),
  is_active: z.boolean(),
};

// POST /api/admin/products, and the "New product" form.
export const productCreateSchema = z.object({
  ...productFields,
  stock_qty: stockQty.default(0),
  low_stock_threshold: productFields.low_stock_threshold.default(10),
  is_featured: productFields.is_featured.default(false),
  is_active: productFields.is_active.default(true),
});

const atLeastOneField = (data) => Object.values(data).some((value) => value !== undefined);

// PATCH /api/admin/products/:id: any of the fields; stock has its own endpoint.
export const productUpdateSchema = z
  .object(productFields)
  .partial()
  .refine(atLeastOneField, 'Change at least one field');

// PATCH /api/admin/products/:id/stock: set an exact amount, or add/remove some (adjust_by).
export const stockUpdateSchema = z
  .object({
    stock_qty: stockQty.optional(),
    adjust_by: numberField()
      .pipe(z.number().min(-99_999_999).max(99_999_999))
      .refine((v) => v !== 0, 'Cannot be 0')
      .refine(twoDecimals, 'At most 2 decimal places')
      .optional(),
  })
  .refine((d) => (d.stock_qty === undefined) !== (d.adjust_by === undefined), {
    path: ['stock_qty'],
    message: 'Send either stock_qty or adjust_by',
  });

// PATCH /api/admin/products/:id/active
export const activeSchema = z.object({ is_active: z.boolean() });

// GET /api/admin/products: all products, including inactive ones.
export const adminProductQuerySchema = pageQuerySchema.extend({
  q: optionalText(100),
  category_id: z.coerce.number().int().positive().optional(),
  status: z.enum(['all', 'active', 'inactive']).default('all'),
  stock: z.enum(['low', 'out']).optional(),
});

// A parent category: a category id, or "" / null for "top level".
const parentId = z
  .preprocess(
    (value) => (value === '' ? null : value),
    z.coerce.number().int().positive().nullable()
  )
  .optional();

// POST /api/admin/categories
export const categoryCreateSchema = z.object({
  category_name: z.string().trim().min(2, 'At least 2 characters').max(80),
  parent_category_id: parentId.transform((value) => value ?? null),
});

// PATCH /api/admin/categories/:id: rename and/or move.
export const categoryUpdateSchema = z
  .object({
    category_name: categoryCreateSchema.shape.category_name.optional(),
    parent_category_id: parentId,
  })
  .refine(atLeastOneField, 'Change at least one field');

// ---------------------------------------------------------------------------------------
// Customer: profile and addresses (F03, F05, spec 10.5). The same address rules are used by
// the checkout form (F15), so a saved address and an order address are checked alike.
// ---------------------------------------------------------------------------------------

// PATCH /api/me/profile. The email is read-only (F03).
export const profileSchema = z
  .object({
    full_name: registerSchema.shape.full_name.optional(),
    phone: phoneSchema.optional(),
  })
  .refine(atLeastOneField, 'Change at least one field');

// Empty text means "not given" and is stored as NULL.
const addressText = (max) =>
  z
    .string()
    .trim()
    .max(max, `At most ${max} characters`)
    .nullable()
    .optional()
    .transform((value) => value || null);

// The address fields with no cross-field rules yet (columns of addresses / orders).
export const addressFields = {
  address_type: z.enum(ADDRESS_TYPES, { message: 'Choose hostel or home' }),
  hostel_id: z
    .preprocess(
      (value) => (value === '' ? null : value),
      z.coerce.number().int().positive().nullable()
    )
    .optional()
    .transform((value) => value ?? null),
  block_or_wing: addressText(30),
  room_no: addressText(20),
  house_no: addressText(30),
  street_area: addressText(150),
  city: z
    .string()
    .trim()
    .max(60, 'At most 60 characters')
    .optional()
    .transform((value) => value || 'Islamabad'),
  landmark: addressText(150),
};

// BR1 (same rule as CHECK ck_addresses_type): a HOSTEL address needs the hostel and room; a
// HOME address needs house no and street/area. The fields of the other type are cleared,
// so a hostel address never carries a stale house number.
export function addressRules(data, ctx) {
  const need = (field, message) => {
    if (!data[field]) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [field], message });
  };
  if (data.address_type === 'HOSTEL') {
    need('hostel_id', 'Choose your hostel');
    need('room_no', 'Enter your room number');
  } else if (data.address_type === 'HOME') {
    need('house_no', 'Enter your house number');
    need('street_area', 'Enter your street or area');
  }
}

export function cleanAddress(data) {
  if (data.address_type === 'HOSTEL') return { ...data, house_no: null, street_area: null };
  return { ...data, hostel_id: null, block_or_wing: null, room_no: null };
}

export const addressSchema = z
  .object(addressFields)
  .superRefine(addressRules)
  .transform(cleanAddress);

// POST /api/me/addresses
export const addressCreateSchema = z
  .object({ ...addressFields, is_default: z.boolean().default(false) })
  .superRefine(addressRules)
  .transform(cleanAddress);

// PATCH /api/me/addresses/:id: any fields. The server merges them with the saved address and
// checks the result with addressSchema, because the rules depend on fields not sent.
export const addressUpdateSchema = z
  .object({
    address_type: addressFields.address_type.optional(),
    hostel_id: z
      .preprocess(
        (value) => (value === '' ? null : value),
        z.coerce.number().int().positive().nullable()
      )
      .optional(),
    block_or_wing: z.string().trim().max(30).nullable().optional(),
    room_no: z.string().trim().max(20).nullable().optional(),
    house_no: z.string().trim().max(30).nullable().optional(),
    street_area: z.string().trim().max(150).nullable().optional(),
    city: z.string().trim().max(60).optional(),
    landmark: z.string().trim().max(150).nullable().optional(),
    is_default: z.boolean().optional(),
  })
  .refine(atLeastOneField, 'Change at least one field');

// ---------------------------------------------------------------------------------------
// Cart (F13, F14, spec 10.6). The quantity step (0.25 kg, whole dozens and pieces) depends
// on the product's unit, so MySQL checks it (triggers trg_cart_items_bi/bu, BR21).
// ---------------------------------------------------------------------------------------

const cartQuantity = numberField()
  .pipe(z.number().positive('Must be more than 0').max(10_000, 'At most 10,000'))
  .refine(twoDecimals, 'At most 2 decimal places');

// POST /api/cart/items
export const cartAddSchema = z.object({
  product_id: z.coerce.number().int().positive(),
  quantity: cartQuantity,
});

// PATCH /api/cart/items/:id
export const cartUpdateSchema = z.object({ quantity: cartQuantity });

// ---------------------------------------------------------------------------------------
// Checkout (F15, F51, F17, spec 10.7 POST /api/orders). The address follows the same rules
// as a saved address (F05). The API names the type `delivery_type` (as the orders column);
// the form reuses the address fields, where it is `address_type`. Both are accepted.
// ---------------------------------------------------------------------------------------

export const checkoutSchema = z
  .preprocess(
    (value) =>
      value && typeof value === 'object'
        ? { ...value, address_type: value.delivery_type ?? value.address_type }
        : value,
    z
      .object({
        ...addressFields,
        slot_id: z.coerce
          .number({ invalid_type_error: 'Choose a delivery slot' })
          .int()
          .positive('Choose a delivery slot'),
        whatsapp_number: z
          .string({ required_error: 'Enter your WhatsApp number' })
          .trim()
          .regex(PHONE_REGEX, 'Use 03XXXXXXXXX or +923XXXXXXXXX'),
        customer_note: addressText(255),
      })
      .superRefine(addressRules)
  )
  .transform((data) => {
    const { address_type: deliveryType, ...rest } = cleanAddress(data);
    return { ...rest, delivery_type: deliveryType };
  });

// ---------------------------------------------------------------------------------------
// Admin: orders, riders, slots (F47, F46, spec 10.9) and the rider portal (spec 10.8).
// ---------------------------------------------------------------------------------------

// A calendar date in a query string: YYYY-MM-DD.
export const dateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Use the format YYYY-MM-DD')
  .refine((s) => !Number.isNaN(Date.parse(`${s}T00:00:00Z`)), 'Not a real date');

const dateRange = {
  from: dateSchema.optional(),
  to: dateSchema.optional(),
};
const fromBeforeTo = (d) => !d.from || !d.to || d.from <= d.to;

// GET /api/admin/orders: filters from v_order_summary.
export const adminOrderQuerySchema = pageQuerySchema
  .extend({
    status: z.enum(ORDER_STATUSES).optional(),
    ...dateRange,
    slot_id: z.coerce.number().int().positive().optional(),
    hostel_id: z.coerce.number().int().positive().optional(),
    q: optionalText(100),
  })
  .refine(fromBeforeTo, { path: ['to'], message: '"To" must be on or after "From"' });

// POST /api/admin/orders/:id/status: only these two moves are the admin's (spec 5.2).
export const adminOrderStatusSchema = z.object({
  status: z.enum(['CONFIRMED', 'PACKED'], { message: 'Status must be CONFIRMED or PACKED' }),
});

// POST /api/admin/orders/:id/assign
export const assignRiderSchema = z.object({
  rider_id: z.coerce
    .number({ invalid_type_error: 'Choose a rider' })
    .int()
    .positive('Choose a rider'),
  // The delivery the page showed when the admin chose; null = "no rider has it". If a rider
  // claimed meanwhile, the assignment is refused instead of replacing that rider (D72).
  current_delivery_id: z.number().int().positive().nullable().default(null),
});

// POST /api/admin/orders/:id/reschedule
export const rescheduleSchema = z.object({
  slot_id: z.coerce.number({ invalid_type_error: 'Choose a slot' }).int().positive('Choose a slot'),
  // Shown to the customer in the notification (D83; also checked in MySQL).
  reason: z
    .string({ required_error: 'Give a reason' })
    .trim()
    .min(5, 'Give a reason of at least 5 characters')
    .max(200, 'At most 200 characters'),
});

// POST /api/me/notifications/seen: everything up to the newest one the page showed, so one
// that arrives at the same moment stays new (D83).
export const notificationsSeenSchema = z.object({
  up_to: z.number().int().positive(),
});

// POST /api/admin/orders/:id/complete: BR16, at least 10 characters (also checked in MySQL).
export const adminCompleteSchema = z.object({
  reason: z
    .string({ required_error: 'Give a reason' })
    .trim()
    .min(10, 'Give a reason of at least 10 characters')
    .max(200, 'At most 200 characters'),
});

// POST /api/admin/riders/:id/status: blocking needs a reason (CHECK ck_users_block).
export const riderStatusSchema = z
  .object({
    status: z.enum(USER_STATUSES, { message: 'Status must be ACTIVE or BLOCKED' }),
    reason: z.string().trim().max(200, 'At most 200 characters').optional(),
  })
  .superRefine((d, ctx) => {
    if (d.status === 'BLOCKED' && (!d.reason || d.reason.length < 5)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Give a reason of at least 5 characters',
      });
    }
  });

// GET /api/admin/slots?from&to and GET /api/rider/me/stats?from&to
export const dateRangeQuerySchema = z
  .object(dateRange)
  .refine(fromBeforeTo, { path: ['to'], message: '"To" must be on or after "From"' });

// GET /api/rider/deliveries?status=active|done
export const riderDeliveriesQuerySchema = z.object({
  status: z.enum(['active', 'done']).default('active'),
});

// POST /api/rider/deliveries/:id/complete: the customer's 4-digit code (leading zeros kept).
export const deliveryCodeSchema = z.object({
  code: z
    .string({ required_error: 'Enter the 4-digit code' })
    .trim()
    .regex(/^\d{4}$/, 'Enter the 4-digit code'),
});

// POST /api/rider/deliveries/:id/fail: F36, at least 5 characters (also checked in MySQL).
export const failDeliverySchema = z.object({
  reason: z
    .string({ required_error: 'Give a reason' })
    .trim()
    .min(5, 'Give a reason of at least 5 characters')
    .max(200, 'At most 200 characters'),
});

// PATCH /api/rider/me
export const riderAvailabilitySchema = z.object({ is_available: z.boolean() });

// POST /api/orders/items/:id/review (F37). There is no product_id: it comes from the order
// item in the database (trigger trg_reviews_bi, test T34).
export const reviewSchema = z.object({
  rating: z
    .number({ required_error: 'Choose 1 to 5 stars', invalid_type_error: 'Choose 1 to 5 stars' })
    .int('Choose 1 to 5 stars')
    .min(1, 'Choose 1 to 5 stars')
    .max(5, 'Choose 1 to 5 stars'),
  comment: addressText(500),
});
