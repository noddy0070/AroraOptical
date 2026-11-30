import test from 'node:test';
import assert from 'node:assert/strict';
import User from '../models/user.model.js';
import Prescription from '../models/prescription.model.js';
import { authMiddleware } from '../middleware/auth.js';
import {
  addPrescription,
  deletePrescription,
  getPrescriptions,
  updatePrescription,
} from './prescription.controller.js';

const OWNER_ID = '507f1f77bcf86cd799439011';
const OTHER_ID = '507f1f77bcf86cd799439012';
const PRESCRIPTION_ID = '507f1f77bcf86cd799439013';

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

const existingPrescription = () => ({
  _id: PRESCRIPTION_ID,
  userId: OWNER_ID,
  prescriptionName: 'Existing',
  prescriptionDate: '2026-01-01',
  rightEye: { sphere: -1, cylinder: -0.5, axis: 90 },
  leftEye: { sphere: 0.5 },
  pupillaryDistance: { main: '62' },
  prescriptionType: 'Distance',
  termsAccepted: true,
  set(data) {
    Object.assign(this, data);
  },
  async save() {},
});

test('create derives prescription ownership from the authenticated user', async (t) => {
  let created;
  t.mock.method(Prescription, 'create', async (data) => {
    created = { ...data, _id: PRESCRIPTION_ID };
    return created;
  });
  t.mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));

  const res = response();
  await addPrescription({
    user: { id: OWNER_ID },
    body: {
      userId: OTHER_ID,
      prescriptionName: 'My prescription',
      prescriptionDate: '2026-12-01',
      termsAccepted: true,
    },
  }, res);

  assert.equal(res.statusCode, 201);
  assert.equal(created.userId, OWNER_ID);
  assert.equal(res.body.prescriptionId, PRESCRIPTION_ID);
});

test('list uses the authenticated owner and rejects another user ID', async (t) => {
  let requestedOwner;
  t.mock.method(Prescription, 'find', (query) => {
    requestedOwner = query.userId;
    return { sort: async () => [{ _id: PRESCRIPTION_ID }] };
  });

  const ownRes = response();
  await getPrescriptions({ user: { id: OWNER_ID }, params: {} }, ownRes);
  assert.equal(ownRes.statusCode, 200);
  assert.equal(requestedOwner, OWNER_ID);

  const otherRes = response();
  await getPrescriptions({ user: { id: OWNER_ID }, params: { userId: OTHER_ID } }, otherRes);
  assert.equal(otherRes.statusCode, 403);
});

test('owner can update and delete a saved prescription', async (t) => {
  const record = existingPrescription();
  let updateQuery;
  let deleteQuery;
  t.mock.method(Prescription, 'findOne', async (query) => {
    updateQuery = query;
    return record;
  });
  t.mock.method(Prescription, 'deleteOne', async (query) => {
    deleteQuery = query;
    return { deletedCount: 1 };
  });
  t.mock.method(User, 'updateOne', async () => ({ matchedCount: 1 }));

  const updateRes = response();
  await updatePrescription({
    user: { id: OWNER_ID },
    params: { id: PRESCRIPTION_ID },
    body: { prescriptionName: 'Updated name' },
  }, updateRes);
  assert.equal(updateRes.statusCode, 200);
  assert.equal(updateQuery.userId, OWNER_ID);
  assert.equal(record.prescriptionName, 'Updated name');

  const deleteRes = response();
  await deletePrescription({
    user: { id: OWNER_ID },
    params: { id: PRESCRIPTION_ID },
  }, deleteRes);
  assert.equal(deleteRes.statusCode, 200);
  assert.equal(deleteQuery.userId, OWNER_ID);
});

test('a user cannot update or delete another user’s prescription', async (t) => {
  let deletionAttempted = false;
  t.mock.method(Prescription, 'findOne', async (query) => {
    assert.equal(query.userId, OWNER_ID);
    return null;
  });
  t.mock.method(Prescription, 'deleteOne', async () => {
    deletionAttempted = true;
    return { deletedCount: 1 };
  });

  const updateRes = response();
  await updatePrescription({
    user: { id: OWNER_ID },
    params: { id: PRESCRIPTION_ID },
    body: { prescriptionName: 'Changed' },
  }, updateRes);
  assert.equal(updateRes.statusCode, 404);

  const deleteRes = response();
  await deletePrescription({
    user: { id: OWNER_ID },
    params: { id: PRESCRIPTION_ID },
  }, deleteRes);
  assert.equal(deleteRes.statusCode, 404);
  assert.equal(deletionAttempted, false);
});

test('prescription routes reject unauthenticated requests', () => {
  const res = response();
  let nextCalled = false;
  authMiddleware({ cookies: {} }, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 401);
  assert.equal(nextCalled, false);
});
