// zod schemas shared by the server (request validation) and the web app (forms), so both
// apply exactly the same rules. Max lengths equal the column sizes (spec 11).
import { z } from 'zod';
import { PHONE_REGEX, PRODUCT_SORTS, USER_TYPES } from './constants.js';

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
