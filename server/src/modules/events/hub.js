// Live updates: the open connections (Server-Sent Events), one per open page of a logged-in
// user. Only a topic name is ever sent ("orders"), never data: the page then asks the normal
// API again, which checks what this user may see.
// The list is in memory, so it works for one API process, which is what this project runs.
import { pool } from '../../db.js';

const HEARTBEAT_MS = 25_000;
export const MAX_STREAMS_PER_USER = 10;

const streams = new Set(); // {res, userId, role}
let timer = null;

export const hasStreams = () => streams.size > 0;
export const countStreams = (userId) => [...streams].filter((s) => s.userId === userId).length;

export function addStream(stream) {
  streams.add(stream);
  timer ??= setInterval(heartbeat, HEARTBEAT_MS);
  timer.unref(); // the heartbeat alone never keeps the process running
}

export function removeStream(stream) {
  streams.delete(stream);
  if (streams.size === 0) {
    clearInterval(timer);
    timer = null;
  }
}

// Sends a topic to every stream for which isFor(stream) is true.
export function send(topic, isFor = () => true) {
  for (const stream of streams) {
    if (isFor(stream)) stream.res.write(`event: ${topic}\ndata: changed\n\n`);
  }
}

export function closeUser(userId) {
  for (const stream of [...streams]) if (stream.userId === userId) stream.res.end();
}

// Keeps connections open through proxies, and closes those of accounts that were blocked or
// changed role without an announcement (e.g. directly in MySQL).
export async function heartbeat() {
  for (const { res } of streams) res.write(': still here\n\n');
  const ids = [...new Set([...streams].map((s) => s.userId))];
  if (ids.length === 0) return;
  try {
    const [rows] = await pool.query(
      "SELECT user_id, role FROM users WHERE status = 'ACTIVE' AND user_id IN (?)",
      [ids]
    );
    const roles = new Map(rows.map((r) => [r.user_id, r.role]));
    for (const stream of [...streams]) {
      if (ids.includes(stream.userId) && roles.get(stream.userId) !== stream.role) {
        stream.res.end();
      }
    }
  } catch (err) {
    console.error('Live updates: account check failed:', err.message);
  }
}
