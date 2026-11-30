const PRESCRIPTION_TYPES = ['Distance', 'Reading', 'Bifocal', 'Progressive', 'Computer', 'Mixed'];

const has = (object, key) => Object.prototype.hasOwnProperty.call(object, key);

const readValue = (body, existing, nestedKey, flatKey, parent, childKey) => {
  if (parent && has(body[parent] || {}, childKey)) return body[parent][childKey];
  if (has(body, flatKey)) return body[flatKey];
  return existing?.[nestedKey];
};

const numberOrUndefined = (value) => {
  if (value === '' || value === null || value === undefined) return undefined;
  const number = Number(value);
  if (!Number.isFinite(number)) throw new Error('Prescription measurements must be numbers.');
  return number;
};

const eyeValues = (body, existing, side, prefix) => ({
  sphere: numberOrUndefined(readValue(body, existing?.[side], 'sphere', `${prefix}Sphere`, side, 'sphere')),
  cylinder: numberOrUndefined(readValue(body, existing?.[side], 'cylinder', `${prefix}Cylinder`, side, 'cylinder')),
  axis: numberOrUndefined(readValue(body, existing?.[side], 'axis', `${prefix}Axis`, side, 'axis')),
  add: numberOrUndefined(readValue(body, existing?.[side], 'add', `${prefix}Near`, side, 'add')),
});

export const buildPrescriptionData = (body, existing = null) => {
  const prescriptionName = has(body, 'prescriptionName')
    ? String(body.prescriptionName || '').trim()
    : existing?.prescriptionName;
  const prescriptionDate = has(body, 'prescriptionDate')
    ? String(body.prescriptionDate || '').trim()
    : existing?.prescriptionDate;

  if (!prescriptionName) throw new Error('Prescription name is required.');
  if (!prescriptionDate) throw new Error('Prescription date is required.');
  if (!existing && body.termsAccepted !== true) {
    throw new Error('Please accept the prescription terms.');
  }

  const pd = body.pupillaryDistance || {};
  const pdMain = has(pd, 'main')
    ? pd.main
    : has(body, 'prescriptionPupilsDistance')
      ? body.prescriptionPupilsDistance
      : existing?.pupillaryDistance?.main;
  const pdLeft = has(pd, 'left')
    ? pd.left
    : has(body, 'prescriptionLeftPupilsDistance')
      ? body.prescriptionLeftPupilsDistance
      : existing?.pupillaryDistance?.left;
  const pdRight = has(pd, 'right')
    ? pd.right
    : has(body, 'prescriptionRightPupilsDistance')
      ? body.prescriptionRightPupilsDistance
      : existing?.pupillaryDistance?.right;
  const prescriptionType = body.prescriptionType ?? existing?.prescriptionType ?? 'Distance';
  if (!PRESCRIPTION_TYPES.includes(prescriptionType)) {
    throw new Error('Invalid prescription type.');
  }

  const data = {
    prescriptionName,
    prescriptionDate,
    rightEye: eyeValues(body, existing, 'rightEye', 'prescriptionRight'),
    leftEye: eyeValues(body, existing, 'leftEye', 'prescriptionLeft'),
    pupillaryDistance: {
      main: pdMain === '' ? undefined : pdMain,
      left: numberOrUndefined(pdLeft),
      right: numberOrUndefined(pdRight),
      hasTwoValues: has(pd, 'hasTwoValues')
        ? Boolean(pd.hasTwoValues)
        : Boolean(pdLeft || pdRight || existing?.pupillaryDistance?.hasTwoValues),
    },
    otherDetails: has(body, 'otherDetails')
      ? String(body.otherDetails || '').trim()
      : has(body, 'prescriptionOtherDetails')
        ? String(body.prescriptionOtherDetails || '').trim()
        : existing?.otherDetails,
    prescriptionType,
    termsAccepted: existing?.termsAccepted || body.termsAccepted === true,
  };

  if (has(body, 'prescriptionImage')) {
    data.prescriptionImage = body.prescriptionImage || undefined;
  } else if (existing?.prescriptionImage) {
    data.prescriptionImage = existing.prescriptionImage;
  }

  return data;
};
