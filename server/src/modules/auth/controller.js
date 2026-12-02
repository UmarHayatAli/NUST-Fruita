// HTTP layer for /api/auth: reads the request, calls the service, sets the cookie, replies.
import { clearSessionCookie, setSessionCookie } from '../../middleware/auth.js';
import * as service from './service.js';

export async function register(req, res) {
  const user = await service.register(req.body);
  setSessionCookie(res, user.user_id); // F01: registering also logs the user in
  res.status(201).json({ user });
}

export async function login(req, res) {
  const user = await service.login(req.body);
  setSessionCookie(res, user.user_id);
  res.json({ user });
}

export function logout(req, res) {
  clearSessionCookie(res);
  res.status(204).end();
}

export async function me(req, res) {
  res.json(await service.findPublicUser(req.user.user_id));
}

export async function changePassword(req, res) {
  await service.changePassword(req.user.user_id, req.body);
  res.status(204).end();
}
