import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test, { after, before } from 'node:test';
import jwt from 'jsonwebtoken';

const root = await fs.mkdtemp(path.join(os.tmpdir(), 'uploads-test-'));
process.env.UPLOADS_ROOT = root;
process.env.PUBLIC_URL_SECRET = 'test-public-secret';
process.env.PUBLIC_LINK_TTL_SECONDS = '604800';
const { app } = await import('../src/app.js');

const DAY = 24 * 60 * 60;
let server;

const link = ({ filename, ageDays, ttlSeconds = 7 * DAY, secret = 'test-public-secret' }) => {
  const iat = Math.floor(Date.now() / 1000) - ageDays * DAY;
  const token = jwt.sign({ typ: 'public-file', username: 'tienda', filename, iat, exp: iat + ttlSeconds }, secret);
  return `http://127.0.0.1:${server.address().port}/public/${token}`;
};

before(async () => {
  await fs.mkdir(path.join(root, 'tienda'));
  await fs.writeFile(path.join(root, 'tienda', 'logo.webp'), 'logo');
  await fs.writeFile(path.join(root, 'tienda', 'factura.pdf'), 'factura');
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve) => server.once('listening', resolve));
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await fs.rm(root, { recursive: true, force: true });
});

test('una imagen publicada se sigue viendo despues de los 7 dias', async () => {
  const response = await fetch(link({ filename: 'logo.webp', ageDays: 29 }));
  assert.equal(response.status, 200);
  assert.equal(await response.text(), 'logo');
});

test('un documento compartido sigue venciendo', async () => {
  assert.equal((await fetch(link({ filename: 'factura.pdf', ageDays: 1 }))).status, 200);
  assert.equal((await fetch(link({ filename: 'factura.pdf', ageDays: 29 }))).status, 401);
});

test('una imagen compartida a proposito por menos tiempo sigue venciendo', async () => {
  assert.equal((await fetch(link({ filename: 'logo.webp', ageDays: 1, ttlSeconds: 3600 }))).status, 401);
});

test('un enlace con otra firma no se acepta aunque sea de una imagen', async () => {
  assert.equal((await fetch(link({ filename: 'logo.webp', ageDays: 29, secret: 'otra' }))).status, 401);
});
