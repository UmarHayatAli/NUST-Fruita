// Turns MySQL errors into API errors (spec 8.1). The business rules live in MySQL; this file
// only translates their errors, it never re-checks the rules itself.
import { AppError } from './appError.js';

// HTTP status for every ERR_ code a procedure or trigger can raise (spec 8.1).
const STATUS_BY_CODE = {
  ERR_VALIDATION: 422,
  ERR_QUANTITY_STEP: 422,
  ERR_FORBIDDEN: 403,
  ERR_NOT_FOUND: 404,
  ERR_CART_EMPTY: 409,
  ERR_STOCK: 409,
  ERR_INACTIVE: 409,
  ERR_SLOT_UNAVAILABLE: 409,
  ERR_SLOT_FULL: 409,
  ERR_BAD_TRANSITION: 409,
  ERR_ALREADY_CLAIMED: 409,
  ERR_RIDER_UNAVAILABLE: 409,
  ERR_REVIEW_NOT_ALLOWED: 409,
  ERR_DUPLICATE: 409,
  ERR_NOTHING_TO_RECEIVE: 409,
  ERR_CASH_CHANGED: 409,
  ERR_NO_ACTOR: 500,
};

// Which form field a CHECK constraint is about, so the page can show the error under it.
const FIELD_BY_CHECK = {
  ck_orders_whatsapp: 'whatsapp_number',
  ck_orders_address: 'address',
  ck_addresses_type: 'address',
  ck_products_price: 'price',
  ck_products_stock: 'stock_qty',
  ck_products_threshold: 'low_stock_threshold',
  ck_cart_items_qty: 'quantity',
  ck_order_items_qty: 'quantity',
  ck_slots_time: 'end_time',
  ck_slots_capacity: 'max_orders',
  ck_reviews_rating: 'rating',
};

// Friendly messages for unique keys (error 1062), by constraint name.
const DUPLICATE_BY_KEY = {
  uq_users_email: { field: 'email', message: 'Email already registered' },
  uq_users_nust_reg_no: {
    field: 'nust_reg_no',
    message: 'This NUST registration number is already registered',
  },
  uq_hostels_name: { field: 'hostel_name', message: 'A hostel with this name already exists' },
  uq_categories_name: {
    field: 'category_name',
    message: 'A category with this name already exists',
  },
  uq_slots_start: {
    field: 'start_time',
    message: 'A slot already starts at this time on this day',
  },
  uq_reviews_item: { field: 'order_item_id', message: 'You have already reviewed this item' },
};

// Friendly messages when a foreign key points at a missing row (error 1452).
const MISSING_BY_FK = {
  fk_products_category: { field: 'category_id', message: 'This category does not exist' },
  fk_categories_parent: {
    field: 'parent_category_id',
    message: 'The parent category does not exist',
  },
  fk_addresses_hostel: { field: 'hostel_id', message: 'This hostel does not exist' },
  fk_orders_hostel: { field: 'hostel_id', message: 'This hostel does not exist' },
  fk_orders_slot: { field: 'slot_id', message: 'This delivery slot does not exist' },
};

// Returns an AppError for a known MySQL error, or null for anything else.
export function fromDbError(err) {
  // Our own SIGNAL: MESSAGE_TEXT is 'ERR_CODE|Human message' (MySQL error 1644).
  if (err.errno === 1644 && err.sqlMessage?.includes('|')) {
    const [code, message] = err.sqlMessage.split('|');
    return new AppError(STATUS_BY_CODE[code] ?? 400, code, message);
  }
  // A CHECK constraint failed (3819): "Check constraint 'ck_orders_whatsapp' is violated."
  if (err.errno === 3819) {
    const constraint = err.sqlMessage.match(/'([^']+)'/)?.[1];
    const field = FIELD_BY_CHECK[constraint];
    return new AppError(422, 'ERR_VALIDATION', `Invalid value${field ? ` for ${field}` : ''}`, {
      field,
      constraint,
    });
  }
  // A unique key was violated (1062): "Duplicate entry 'x' for key 'users.uq_users_email'".
  if (err.errno === 1062) {
    const key = err.sqlMessage.match(/for key '(?:[^.']+\.)?([^']+)'/)?.[1];
    if (key === 'uq_deliveries_active_order') {
      return new AppError(409, 'ERR_ALREADY_CLAIMED', 'Another rider already holds this order');
    }
    const known = DUPLICATE_BY_KEY[key];
    return new AppError(409, 'ERR_DUPLICATE', known?.message ?? 'This already exists', {
      field: known?.field,
    });
  }
  // A foreign key blocks a delete (1451): e.g. a category that still has products (BR12).
  if (err.errno === 1451) {
    return new AppError(409, 'ERR_IN_USE', 'This record is in use and cannot be deleted');
  }
  // A foreign key points at a row that does not exist (1452): e.g. an unknown category id.
  if (err.errno === 1452) {
    const constraint = err.sqlMessage.match(/CONSTRAINT `([^`]+)`/)?.[1];
    const known = MISSING_BY_FK[constraint];
    return new AppError(422, 'ERR_VALIDATION', known?.message ?? 'A linked record does not exist', {
      field: known?.field,
      constraint,
    });
  }
  // Two transactions waited for each other (1213) or waited too long for a lock (1205).
  // MySQL already rolled back; asking the user to try again is the honest answer.
  if (err.errno === 1213 || err.errno === 1205) {
    return new AppError(409, 'ERR_BUSY', 'The shop is busy right now, please try again');
  }
  return null;
}
