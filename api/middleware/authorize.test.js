import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/user.model.js';
import { authorize } from './authorize.js';

const response = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

for (const role of ['user', 'product-manager']) {
  test(`${role} cannot access admin-only endpoints`, async (t) => {
    t.mock.method(User, 'findById', () => ({
      select: async () => ({ role }),
    }));

    const res = response();
    let nextCalled = false;
    await authorize('admin', 'super-admin')(
      { user: { id: '507f1f77bcf86cd799439011' }, method: 'GET', path: '/api/admin/get-users' },
      res,
      () => { nextCalled = true; }
    );

    assert.equal(res.statusCode, 403);
    assert.equal(nextCalled, false);
  });
}

for (const role of ['admin', 'super-admin']) {
  test(`${role} can access admin-only endpoints`, async (t) => {
    t.mock.method(User, 'findById', () => ({
      select: async () => ({ role }),
    }));

    const res = response();
    let nextCalled = false;
    const req = { user: { id: '507f1f77bcf86cd799439011' } };
    await authorize('admin', 'super-admin')(req, res, () => { nextCalled = true; });

    assert.equal(nextCalled, true);
    assert.equal(req.userRole, role);
  });
}

test('authorization middleware rejects missing authentication', async () => {
  const res = response();
  let nextCalled = false;
  await authorize('admin')({}, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});
