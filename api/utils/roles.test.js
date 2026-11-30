import test from 'node:test';
import assert from 'node:assert/strict';
import { canAssignRole, canManageUser } from './roles.js';

const target = (id, role) => ({ _id: id, role });

test('super-admin can assign every supported role', () => {
  for (const role of ['super-admin', 'admin', 'product-manager', 'user']) {
    assert.equal(canAssignRole('super-admin', role), true);
  }
});

test('admin can assign any supported role except super-admin', () => {
  for (const role of ['admin', 'product-manager', 'user']) {
    assert.equal(canAssignRole('admin', role), true);
  }
  assert.equal(canAssignRole('admin', 'super-admin'), false);
  assert.equal(canAssignRole('admin', 'unknown'), false);
});

test('admin can manage admin accounts but cannot modify super-admin accounts', () => {
  assert.equal(canManageUser('actor', 'admin', target('peer', 'admin'), 'update'), true);
  assert.equal(canManageUser('actor', 'admin', target('root', 'super-admin'), 'view'), true);
  assert.equal(canManageUser('actor', 'admin', target('root', 'super-admin'), 'delete'), false);
  assert.equal(canManageUser('actor', 'admin', target('root', 'super-admin'), 'role'), false);
});

test('admins cannot remove, block, or change their own role', () => {
  for (const action of ['delete', 'block', 'role']) {
    assert.equal(canManageUser('actor', 'admin', target('actor', 'admin'), action), false);
  }
  assert.equal(canManageUser('actor', 'admin', target('actor', 'admin'), 'update'), true);
});

test('product managers and customers cannot manage user accounts', () => {
  for (const role of ['product-manager', 'user']) {
    assert.equal(canManageUser('actor', role, target('peer', 'user'), 'view'), false);
    assert.equal(canAssignRole(role, 'admin'), false);
  }
});

test('super-admin retains unrestricted user management', () => {
  for (const action of ['view', 'update', 'role', 'block', 'delete']) {
    assert.equal(canManageUser('root', 'super-admin', target('root', 'super-admin'), action), true);
  }
});
