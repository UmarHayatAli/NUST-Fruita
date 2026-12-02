// Paged list responses (spec 6.3): { data: [...], page, page_size, total }.
export const offsetOf = ({ page, page_size }) => (page - 1) * page_size;

export const pageOf = (rows, total, { page, page_size }) => ({
  data: rows,
  page,
  page_size,
  total,
});
