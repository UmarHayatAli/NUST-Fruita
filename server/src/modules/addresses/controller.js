// HTTP layer for /api/me/addresses (spec 10.5). req.user is the logged-in customer.
import * as service from './service.js';

export const list = async (req, res) => res.json(await service.listAddresses(req.user.user_id));
export const create = async (req, res) =>
  res.status(201).json(await service.createAddress(req.user.user_id, req.body));
export const update = async (req, res) =>
  res.json(await service.updateAddress(req.user.user_id, req.params.id, req.body));
export const makeDefault = async (req, res) =>
  res.json(await service.setDefault(req.user.user_id, req.params.id));
export const remove = async (req, res) => {
  await service.deleteAddress(req.user.user_id, req.params.id);
  res.status(204).end();
};
