export const USER_ROLES = Object.freeze([
  'super-admin',
  'admin',
  'product-manager',
  'user',
]);

export const ADMIN_ROLES = Object.freeze([
  'super-admin',
  'admin',
  'product-manager',
]);

export const USER_MANAGER_ROLES = Object.freeze(['super-admin', 'admin']);

export const isValidRole = (role) => USER_ROLES.includes(role);

export const canAssignRole = (actorRole, targetRole) => {
  if (!isValidRole(targetRole)) return false;
  if (actorRole === 'super-admin') return true;
  return actorRole === 'admin' && targetRole !== 'super-admin';
};

export const canManageUser = (actorId, actorRole, targetUser, action = 'view') => {
  if (!targetUser || !USER_MANAGER_ROLES.includes(actorRole)) return false;
  if (actorRole === 'super-admin') return true;

  if (targetUser.role === 'super-admin') return action === 'view';

  const isSelf = String(actorId) === String(targetUser._id);
  if (isSelf && ['delete', 'role', 'block'].includes(action)) return false;

  return true;
};
