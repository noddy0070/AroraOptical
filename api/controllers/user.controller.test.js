import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/user.model.js';
import { addUser, adminUpdateUser, deleteUser, update } from './user.controller.js';

const ACTOR_ID = '507f1f77bcf86cd799439011';
const TARGET_ID = '507f1f77bcf86cd799439012';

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

const managedUser = (role = 'user', id = TARGET_ID) => ({
  _id: id,
  role,
  name: 'Target User',
  email: 'target@example.com',
  async save() {},
  toObject() {
    return { ...this, password: 'hashed-password' };
  },
});

test('admin cannot create or promote an account to super-admin', async (t) => {
  const res = response();
  await addUser({
    userRole: 'admin',
    body: { name: 'New User', email: 'new@example.com', password: 'password123', role: 'super-admin' },
  }, res);
  assert.equal(res.statusCode, 403);

  t.mock.method(User, 'findById', async () => managedUser('user'));
  const promoteRes = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: TARGET_ID },
    body: { role: 'super-admin' },
  }, promoteRes);
  assert.equal(promoteRes.statusCode, 403);
});

test('admin cannot update or delete a super-admin account', async (t) => {
  const target = managedUser('super-admin');
  let saveCalled = false;
  let deleteCalled = false;
  target.save = async () => { saveCalled = true; };
  t.mock.method(User, 'findById', async () => target);
  t.mock.method(User, 'deleteOne', async () => { deleteCalled = true; });

  const updateRes = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: TARGET_ID },
    body: { name: 'Modified by admin', role: 'super-admin' },
  }, updateRes);
  assert.equal(updateRes.statusCode, 403);

  const deleteRes = response();
  await deleteUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: TARGET_ID },
  }, deleteRes);
  assert.equal(deleteRes.statusCode, 403);
  assert.equal(saveCalled, false);
  assert.equal(deleteCalled, false);
});

test('admin can promote other users to admin and demote other admins', async (t) => {
  const target = managedUser('product-manager');
  t.mock.method(User, 'findById', async () => target);

  const promoteRes = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: TARGET_ID },
    body: { role: 'admin' },
  }, promoteRes);
  assert.equal(promoteRes.statusCode, 200);
  assert.equal(target.role, 'admin');

  target.role = 'admin';
  const demoteRes = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: TARGET_ID },
    body: { role: 'user' },
  }, demoteRes);
  assert.equal(demoteRes.statusCode, 200);
  assert.equal(target.role, 'user');
});

test('super-admin can promote an account to super-admin', async (t) => {
  const target = managedUser('user');
  t.mock.method(User, 'findById', async () => target);

  const res = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'super-admin',
    params: { id: TARGET_ID },
    body: { role: 'super-admin' },
  }, res);

  assert.equal(res.statusCode, 200);
  assert.equal(target.role, 'super-admin');
  assert.equal(Object.prototype.hasOwnProperty.call(res.body.user, 'password'), false);
});

test('admin cannot demote or delete their own account', async (t) => {
  const self = managedUser('admin', ACTOR_ID);
  let deleteCalled = false;
  t.mock.method(User, 'findById', async () => self);
  t.mock.method(User, 'deleteOne', async () => { deleteCalled = true; });

  const updateRes = response();
  await adminUpdateUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: ACTOR_ID },
    body: { role: 'user' },
  }, updateRes);
  assert.equal(updateRes.statusCode, 403);

  const deleteRes = response();
  await deleteUser({
    user: { id: ACTOR_ID },
    userRole: 'admin',
    params: { id: ACTOR_ID },
  }, deleteRes);
  assert.equal(deleteRes.statusCode, 403);
  assert.equal(deleteCalled, false);
});

test('generic profile update rejects role changes', async () => {
  const res = response();
  await update({
    user: { id: ACTOR_ID },
    params: { id: ACTOR_ID },
    body: { role: 'super-admin' },
  }, res);
  assert.equal(res.statusCode, 400);
});
