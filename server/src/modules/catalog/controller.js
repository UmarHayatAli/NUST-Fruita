// HTTP layer for the public catalog (spec 10.4).
import * as service from './service.js';

export const categories = async (req, res) => res.json(await service.categoryTree());
export const products = async (req, res) => res.json(await service.listProducts(req.query));
export const featured = async (req, res) => res.json(await service.featuredProducts());
export const product = async (req, res) => res.json(await service.productDetail(req.params.id));
export const reviews = async (req, res) =>
  res.json(await service.productReviews(req.params.id, req.query));
export const latestReviews = async (req, res) => res.json(await service.latestReviews());
export const hostels = async (req, res) => res.json(await service.activeHostels());
export const settings = async (req, res) => res.json(await service.publicSettings());
