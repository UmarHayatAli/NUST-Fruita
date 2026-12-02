// The editable site settings (F53, spec 9.7) and the rule for each value. Values are text in
// the database (site_settings.setting_value). Keys not listed here cannot be changed.
import { z } from 'zod';

const text = (max, min = 1) =>
  z
    .string({ required_error: 'Enter a value' })
    .trim()
    .min(min, 'Cannot be empty')
    .max(max, `At most ${max} characters`);

export const SETTING_SCHEMAS = {
  hero_title: text(100),
  hero_subtitle: text(200),
  banner_text: text(120, 0), // may be empty: no banner
  support_whatsapp: z
    .string({ required_error: 'Enter a number' })
    .trim()
    .regex(/^(923|\+923|03)\d{9}$/, 'Use 923XXXXXXXXX, +923XXXXXXXXX or 03XXXXXXXXX'),
  default_slot_capacity: z
    .string({ required_error: 'Enter a number' })
    .trim()
    .regex(/^[1-9]\d{0,2}$/, 'Use a whole number from 1 to 999'),
  store_open: z.enum(['true', 'false'], { message: 'Must be true or false' }),
  badge_fresh_product_ids: z
    .string({ required_error: 'Enter product numbers' })
    .trim()
    .max(500, 'At most 500 characters')
    .regex(/^(\d+(\s*,\s*\d+)*)?$/, 'Use product numbers with commas, e.g. 5,6,23')
    .transform((value) => value.replace(/\s/g, '')),
};

export const MAX_FEATURED = 12;

// PUT /api/admin/featured
export const featuredSchema = z.object({
  product_ids: z
    .array(z.number().int().positive())
    .max(MAX_FEATURED, `At most ${MAX_FEATURED} featured fruits`)
    .transform((ids) => [...new Set(ids)]),
});
