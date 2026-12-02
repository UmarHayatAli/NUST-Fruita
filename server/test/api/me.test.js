// API tests: profile and saved addresses (F03, F05, spec 10.5), against the demo data.
// ali has two addresses (Ghazali, default; Razi); sara has one (Amna).
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { client, insertUser, loggedIn, pool, resetTestDb, validCustomer } from './helpers.js';

const PASSWORD = 'Customer@123';
let ali;
let sara;

beforeAll(async () => {
  await resetTestDb({ withSeed: true });
  ali = await loggedIn('ali@student.nust.edu.pk', PASSWORD);
  sara = await loggedIn('sara@student.nust.edu.pk', PASSWORD);
});
afterAll(async () => pool.end());

const hostelId = async (name) => {
  const [[row]] = await pool.query('SELECT hostel_id FROM hostels WHERE hostel_name = ?', [name]);
  return row.hostel_id;
};
const defaultsOf = async (email) => {
  const [[{ n }]] = await pool.query(
    `SELECT COUNT(*) AS n FROM addresses a JOIN users u ON u.user_id = a.user_id
     WHERE u.email = ? AND a.is_default = TRUE`,
    [email]
  );
  return n;
};

describe('only customers have /api/me (spec 2.3)', () => {
  it('guest 401, rider and admin 403', async () => {
    expect((await client().get('/api/me/addresses')).status).toBe(401);
    await insertUser({ email: 'me.rider@x.com', role: 'RIDER' });
    await insertUser({ email: 'me.admin@x.com', role: 'ADMIN' });
    expect((await (await loggedIn('me.rider@x.com')).get('/api/me/addresses')).status).toBe(403);
    expect(
      (
        await (
          await loggedIn('me.admin@x.com')
        )
          .patch('/api/me/profile')
          .send({ phone: '03001112223' })
      ).status
    ).toBe(403);
  });
});

describe('profile (F03)', () => {
  it('edits name and phone; the email cannot change', async () => {
    const res = await sara
      .patch('/api/me/profile')
      .send({ full_name: '  Sara Ahmed  ', phone: '03219876543', email: 'new@x.com' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({
      full_name: 'Sara Ahmed',
      phone: '03219876543',
      email: 'sara@student.nust.edu.pk',
    });
    expect((await sara.get('/api/auth/me')).body.full_name).toBe('Sara Ahmed');
  });

  it('rejects a bad phone, a short name and an empty change', async () => {
    expect(
      (await sara.patch('/api/me/profile').send({ phone: '12345' })).body.error.details.field
    ).toBe('phone');
    expect((await sara.patch('/api/me/profile').send({ full_name: 'S' })).status).toBe(422);
    expect((await sara.patch('/api/me/profile').send({})).status).toBe(422);
  });
});

describe('addresses (F05)', () => {
  it('lists own addresses, default first, with the hostel name', async () => {
    const res = await ali.get('/api/me/addresses');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(2);
    expect(res.body[0]).toMatchObject({ is_default: true, hostel_name: 'Ghazali' });
    expect(res.body[1]).toMatchObject({ is_default: false, hostel_name: 'Razi' });
  });

  it('checks BR1: a hostel address needs hostel and room, a home address house and street', async () => {
    const noRoom = await ali
      .post('/api/me/addresses')
      .send({ address_type: 'HOSTEL', hostel_id: await hostelId('Beruni') });
    expect(noRoom.status).toBe(422);
    expect(noRoom.body.error.details.field).toBe('room_no');
    const noStreet = await ali
      .post('/api/me/addresses')
      .send({ address_type: 'HOME', house_no: '7' });
    expect(noStreet.body.error.details.field).toBe('street_area');
  });

  it('only active hostels can be chosen; unknown hostels are refused', async () => {
    const paused = await ali
      .post('/api/me/addresses')
      .send({ address_type: 'HOSTEL', hostel_id: await hostelId('Liaquat'), room_no: '12' });
    expect(paused.status).toBe(422);
    expect(paused.body.error).toMatchObject({
      message: 'Deliveries to this hostel are paused',
      details: { field: 'hostel_id' },
    });
    const unknown = await ali
      .post('/api/me/addresses')
      .send({ address_type: 'HOSTEL', hostel_id: 9999, room_no: '12' });
    expect(unknown.status).toBe(422);
    expect(unknown.body.error.details.field).toBe('hostel_id');
  });

  it("adds a home address; the other type's fields are cleared", async () => {
    const res = await ali.post('/api/me/addresses').send({
      address_type: 'HOME',
      house_no: '12',
      street_area: 'Street 4, G-11/2',
      hostel_id: await hostelId('Beruni'), // ignored for HOME
      room_no: '99',
      landmark: 'Near the park',
    });
    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      address_type: 'HOME',
      hostel_id: null,
      room_no: null,
      city: 'Islamabad',
      landmark: 'Near the park',
      is_default: false,
    });
  });

  it('a new default clears the old one in the same transaction (BR8)', async () => {
    const res = await ali.post('/api/me/addresses').send({
      address_type: 'HOSTEL',
      hostel_id: await hostelId('Rehmat'),
      room_no: '5',
      is_default: true,
    });
    expect(res.body.is_default).toBe(true);
    expect(await defaultsOf('ali@student.nust.edu.pk')).toBe(1);
    const list = (await ali.get('/api/me/addresses')).body;
    expect(list[0].hostel_name).toBe('Rehmat');

    const razi = list.find((a) => a.hostel_name === 'Razi');
    const made = await ali.post(`/api/me/addresses/${razi.address_id}/default`);
    expect(made.body.is_default).toBe(true);
    expect(await defaultsOf('ali@student.nust.edu.pk')).toBe(1);
  });

  it("a customer's first address becomes the default by itself", async () => {
    const fresh = client();
    await fresh.post('/api/auth/register').send(validCustomer({ email: 'first.addr@x.com' }));
    const res = await fresh
      .post('/api/me/addresses')
      .send({ address_type: 'HOSTEL', hostel_id: await hostelId('Zakriya'), room_no: '3' });
    expect(res.body.is_default).toBe(true);
  });

  it('edits: changes only what is sent, and the result must still be valid', async () => {
    const [address] = (await ali.get('/api/me/addresses')).body.filter(
      (a) => a.hostel_name === 'Ghazali'
    );
    const url = `/api/me/addresses/${address.address_id}`;
    const res = await ali.patch(url).send({ room_no: '301', block_or_wing: 'B' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ hostel_name: 'Ghazali', room_no: '301', block_or_wing: 'B' });

    const toHomeIncomplete = await ali.patch(url).send({ address_type: 'HOME' });
    expect(toHomeIncomplete.status).toBe(422);
    expect(toHomeIncomplete.body.error.details.field).toBe('house_no');

    const toHome = await ali
      .patch(url)
      .send({ address_type: 'HOME', house_no: '3', street_area: 'Sector H-12' });
    expect(toHome.body).toMatchObject({ address_type: 'HOME', hostel_id: null, room_no: null });
    expect((await ali.patch(url).send({})).status).toBe(422);
  });

  it("another customer's address answers 404 (spec 11)", async () => {
    const [aliAddress] = (await ali.get('/api/me/addresses')).body;
    const url = `/api/me/addresses/${aliAddress.address_id}`;
    expect((await sara.patch(url).send({ room_no: '1' })).status).toBe(404);
    expect((await sara.post(`${url}/default`)).status).toBe(404);
    expect((await sara.delete(url)).status).toBe(404);
    expect((await ali.get('/api/me/addresses')).body[0].address_id).toBe(aliAddress.address_id);
  });

  it('deletes an address; old orders keep their copied address', async () => {
    const [[{ orders }]] = await pool.query('SELECT COUNT(*) AS orders FROM orders');
    const list = (await ali.get('/api/me/addresses')).body;
    const last = list[list.length - 1];
    expect((await ali.delete(`/api/me/addresses/${last.address_id}`)).status).toBe(204);
    expect((await ali.get('/api/me/addresses')).body).toHaveLength(list.length - 1);
    expect((await ali.delete(`/api/me/addresses/${last.address_id}`)).status).toBe(404);
    const [[{ after }]] = await pool.query('SELECT COUNT(*) AS after FROM orders');
    expect(after).toBe(orders);
  });
});
