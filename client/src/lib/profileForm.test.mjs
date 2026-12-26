import test from 'node:test';
import assert from 'node:assert/strict';
import { isDirty, joinName, profileValues, splitName, toPayload, validate } from './profileForm.js';

const user = { _id: 'u1', name: 'Asha Rao Nair', gender: 'Female', number: 9876543210, email: 'a@b.c' };

test('splits and joins names', () => {
  assert.deepEqual(splitName('Asha  Rao Nair'), { firstName: 'Asha', lastName: 'Rao Nair' });
  assert.deepEqual(splitName('Asha'), { firstName: 'Asha', lastName: '' });
  assert.deepEqual(splitName(undefined), { firstName: '', lastName: '' });
  assert.equal(joinName('Asha', ''), 'Asha');
  assert.equal(joinName(' Asha ', ' Rao '), 'Asha Rao');
});

test('starts from the saved profile', () => {
  assert.deepEqual(profileValues(user), { firstName: 'Asha', lastName: 'Rao Nair', gender: 'Female', number: '9876543210' });
  assert.equal(profileValues({ name: 'X' }).gender, 'Male');
  assert.equal(profileValues({ name: 'X' }).number, '');
});

test('saving without modifications is not possible: nothing is dirty', () => {
  const saved = profileValues(user);
  assert.equal(isDirty(saved, { ...saved }), false);
  assert.equal(isDirty(saved, { ...saved, firstName: ' Asha ' }), false); // stray spaces are not a change
});

test('any real edit makes the form dirty, and undoing it makes it clean again', () => {
  const saved = profileValues(user);
  assert.equal(isDirty(saved, { ...saved, gender: 'Male' }), true);
  assert.equal(isDirty(saved, { ...saved, number: '9876543211' }), true);
  const edited = { ...saved, lastName: 'Rao' };
  assert.equal(isDirty(saved, edited), true);
  assert.equal(isDirty(saved, { ...edited, lastName: 'Rao Nair' }), false);
});

test('cancelling restores the saved values', () => {
  const saved = profileValues(user);
  const edited = { ...saved, firstName: 'Zed', number: '1' };
  const afterCancel = { ...saved }; // what the component does on Cancel
  assert.equal(isDirty(saved, edited), true);
  assert.equal(isDirty(saved, afterCancel), false);
});

test('validates the name and the mobile number', () => {
  assert.deepEqual(validate(profileValues(user)), {});
  assert.deepEqual(validate({ ...profileValues(user), firstName: ' ' }), { firstName: 'Please enter your first name.' });
  assert.equal(validate({ ...profileValues(user), number: '12345' }).number, 'Enter a 10-digit mobile number.');
  assert.deepEqual(validate({ ...profileValues(user), number: '' }), {}); // the number is optional
});

test('builds the save request', () => {
  assert.deepEqual(toPayload('u1', { firstName: 'Asha ', lastName: ' Rao', gender: 'Female', number: '9876543210' }),
    { id: 'u1', name: 'Asha Rao', gender: 'Female', number: 9876543210 });
  assert.equal(toPayload('u1', { firstName: 'A', lastName: '', gender: 'Male', number: '' }).number, null); // clearing the number saves it as empty
});
