// HTTP layer for /api/admin/products (spec 10.9).
import * as service from './service.js';

export const list = async (req, res) => res.json(await service.listProducts(req.query));
export const get = async (req, res) => res.json(await service.getProduct(req.params.id));
export const create = async (req, res) =>
  res.status(201).json(await service.createProduct(req.body));
export const update = async (req, res) =>
  res.json(await service.updateProduct(req.params.id, req.body));
export const stock = async (req, res) =>
  res.json(await service.updateStock(req.params.id, req.body));
export const active = async (req, res) =>
  res.json(await service.setActive(req.params.id, req.body.is_active));
export const image = async (req, res) =>
  res.json(await service.replaceImage(req.params.id, req.file.buffer));
