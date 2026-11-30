import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPrescriptionData } from './prescriptionData.js';

test('prescription payload supports the existing manual-entry field names', () => {
  const prescription = buildPrescriptionData({
    prescriptionName: 'Daily pair',
    prescriptionDate: '2026-12-01',
    prescriptionRightSphere: '-1.25',
    prescriptionRightCylinder: '-0.50',
    prescriptionRightAxis: '90',
    prescriptionLeftSphere: '1.00',
    prescriptionPupilsDistance: '63',
    prescriptionLeftPupilsDistance: '31.5',
    prescriptionOtherDetails: 'Distance use',
    termsAccepted: true,
  });

  assert.equal(prescription.rightEye.sphere, -1.25);
  assert.equal(prescription.rightEye.axis, 90);
  assert.equal(prescription.leftEye.sphere, 1);
  assert.equal(prescription.pupillaryDistance.main, '63');
  assert.equal(prescription.pupillaryDistance.left, 31.5);
  assert.equal(prescription.otherDetails, 'Distance use');
  assert.equal(prescription.termsAccepted, true);
});

test('prescription updates preserve fields omitted from a partial update', () => {
  const existing = {
    prescriptionName: 'Old name',
    prescriptionDate: '2026-01-01',
    rightEye: { sphere: -1, cylinder: -0.5, axis: 90, add: undefined },
    leftEye: { sphere: 0.5, cylinder: undefined, axis: undefined, add: undefined },
    pupillaryDistance: { main: '62', left: undefined, right: undefined, hasTwoValues: false },
    prescriptionType: 'Distance',
    termsAccepted: true,
  };

  const updated = buildPrescriptionData({ prescriptionName: 'New name' }, existing);
  assert.equal(updated.prescriptionName, 'New name');
  assert.equal(updated.prescriptionDate, existing.prescriptionDate);
  assert.equal(updated.rightEye.sphere, -1);
  assert.equal(updated.pupillaryDistance.main, '62');
});

test('manual prescriptions require the name, date, and accepted terms', () => {
  assert.throws(() => buildPrescriptionData({
    prescriptionName: 'Pair',
    prescriptionDate: '2026-12-01',
    termsAccepted: false,
  }), /accept the prescription terms/);

  assert.throws(() => buildPrescriptionData({
    prescriptionName: '',
    prescriptionDate: '2026-12-01',
    termsAccepted: true,
  }), /name is required/);
});

test('prescription type is validated against the existing schema enum', () => {
  assert.throws(() => buildPrescriptionData({
    prescriptionName: 'Pair',
    prescriptionDate: '2026-12-01',
    prescriptionType: 'Unsupported',
    termsAccepted: true,
  }), /Invalid prescription type/);
});
