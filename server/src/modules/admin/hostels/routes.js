// /api/admin/hostels (F44, spec 10.9). Mounted behind requireRole('ADMIN'). Hostels are never
// deleted (orders point at them, BR12); switching one off pauses deliveries to it.
import { Router } from 'express';
import { hostelCreateSchema, hostelUpdateSchema, idParamSchema } from '@fruita/shared';
import { pool } from '../../../db.js';
import { validate } from '../../../middleware/validate.js';
import { AppError } from '../../../utils/appError.js';
import { asyncRoute } from '../../../utils/asyncRoute.js';

export const adminHostelRoutes = Router();

const toHostel = (row) => ({ ...row, is_active: Boolean(row.is_active) });

async function getHostel(id) {
  const [[row]] = await pool.query(
    'SELECT hostel_id, hostel_name, gender_type, is_active FROM hostels WHERE hostel_id = ?',
    [id]
  );
  if (!row) throw new AppError(404, 'ERR_NOT_FOUND', 'Hostel not found');
  return toHostel(row);
}

adminHostelRoutes.get(
  '/',
  asyncRoute(async (req, res) => {
    const [rows] = await pool.query(
      `SELECT hostel_id, hostel_name, gender_type, is_active FROM hostels
       ORDER BY gender_type, hostel_name`
    );
    res.json(rows.map(toHostel));
  })
);
adminHostelRoutes.post(
  '/',
  validate({ body: hostelCreateSchema }),
  asyncRoute(async (req, res) => {
    const { hostel_name, gender_type, is_active } = req.body;
    const [result] = await pool.query(
      'INSERT INTO hostels (hostel_name, gender_type, is_active) VALUES (?, ?, ?)',
      [hostel_name, gender_type, is_active]
    );
    res.status(201).json(await getHostel(result.insertId));
  })
);
adminHostelRoutes.patch(
  '/:id',
  validate({ params: idParamSchema, body: hostelUpdateSchema }),
  asyncRoute(async (req, res) => {
    await getHostel(req.params.id); // 404
    const fields = ['hostel_name', 'gender_type', 'is_active'].filter(
      (f) => req.body[f] !== undefined
    );
    await pool.query(
      `UPDATE hostels SET ${fields.map((f) => `${f} = ?`).join(', ')} WHERE hostel_id = ?`,
      [...fields.map((f) => req.body[f]), req.params.id]
    );
    res.json(await getHostel(req.params.id));
  })
);
