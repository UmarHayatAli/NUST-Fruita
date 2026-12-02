// Request validation with zod (spec 10.1 step 4). Each route passes the schemas it needs:
//   validate({ body: registerSchema })
// The cleaned values (trimmed, lower-cased email, unknown fields removed) replace the
// originals, so controllers only ever see valid data. Failures return 422 with one message
// per field, which the web app shows under each input.
import { AppError } from '../utils/appError.js';

export function validate(schemas) {
  return (req, res, next) => {
    const fields = {};
    for (const part of ['params', 'query', 'body']) {
      if (!schemas[part]) continue;
      const result = schemas[part].safeParse(req[part] ?? {});
      if (result.success) {
        req[part] = result.data;
      } else {
        for (const issue of result.error.issues) {
          const field = issue.path.join('.') || part;
          fields[field] ??= issue.message; // keep the first message per field
        }
      }
    }
    const names = Object.keys(fields);
    if (names.length === 0) return next();
    return next(new AppError(422, 'ERR_VALIDATION', fields[names[0]], { field: names[0], fields }));
  };
}
