// Puts an API error onto a react-hook-form form: field errors appear under their inputs
// (details.fields / details.field, spec 12.1); anything else is returned as a message for
// the box at the top of the form.
export function applyServerError(error, setError, fieldNames) {
  const fields =
    error?.details?.fields ??
    (error?.details?.field ? { [error.details.field]: error.message } : {});
  let placed = false;
  for (const [name, message] of Object.entries(fields)) {
    if (fieldNames.includes(name)) {
      setError(name, { type: 'server', message });
      placed = true;
    }
  }
  return placed ? null : (error?.message ?? 'Something went wrong');
}
