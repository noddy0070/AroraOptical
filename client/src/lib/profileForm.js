// Pure helpers for the Profile form, kept apart from the component so they can be tested.

export const splitName = (name) => {
  const [first = '', ...rest] = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return { firstName: first, lastName: rest.join(' ') };
};

export const joinName = (firstName, lastName) => [firstName, lastName].map((v) => String(v ?? '').trim()).filter(Boolean).join(' ');

// The editable values of a user, in the shape the form and the API use
export const profileValues = (user) => ({
  firstName: splitName(user?.name).firstName,
  lastName: splitName(user?.name).lastName,
  gender: user?.gender || 'Male',
  number: user?.number == null ? '' : String(user.number),
});

const clean = (values) => ({
  firstName: String(values.firstName ?? '').trim(),
  lastName: String(values.lastName ?? '').trim(),
  gender: values.gender,
  number: String(values.number ?? '').trim(),
});

// True when the form differs from what was last saved (ignoring stray spaces)
export const isDirty = (saved, current) => {
  const a = clean(saved);
  const b = clean(current);
  return Object.keys(a).some((key) => a[key] !== b[key]);
};

// { field: message } for anything that should block saving
export const validate = (values) => {
  const v = clean(values);
  const errors = {};
  if (!v.firstName) errors.firstName = 'Please enter your first name.';
  if (v.number && !/^\d{10}$/.test(v.number)) errors.number = 'Enter a 10-digit mobile number.';
  return errors;
};

// The body for POST /api/user/update/:id
export const toPayload = (userId, values) => {
  const v = clean(values);
  return { id: userId, name: joinName(v.firstName, v.lastName), gender: v.gender, number: v.number === '' ? null : Number(v.number) }; // null clears a saved number
};
