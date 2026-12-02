// Calls a stored procedure and reads its OUT parameters. OUT values land in session
// variables (@name), which belong to one connection, so the CALL and the SELECT that reads
// them must use the same connection:
//   const { delivery_id } = await callProcedure(
//     'CALL claim_order(?, ?, @delivery_id)', [orderId, riderId], ['delivery_id']);
import { pool } from '../db.js';

export async function callProcedure(sql, params, outNames = []) {
  const conn = await pool.getConnection();
  try {
    await conn.query(sql, params);
    if (outNames.length === 0) return {};
    const [[values]] = await conn.query(
      `SELECT ${outNames.map((name) => `@${name} AS ${name}`).join(', ')}`
    );
    return values;
  } finally {
    conn.release();
  }
}
