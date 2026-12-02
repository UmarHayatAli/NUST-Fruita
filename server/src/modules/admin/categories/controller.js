// HTTP layer for /api/admin/categories (spec 10.9).
import * as service from './service.js';

export const list = async (req, res) => res.json(await service.listCategories());
export const create = async (req, res) =>
  res.status(201).json(await service.createCategory(req.body));
export const update = async (req, res) =>
  res.json(await service.updateCategory(req.params.id, req.body));
export const remove = async (req, res) => {
  await service.deleteCategory(req.params.id);
  res.status(204).end();
};
