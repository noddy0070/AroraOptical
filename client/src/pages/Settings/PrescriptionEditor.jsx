import { useState } from 'react';
import axios from 'axios';
import { api } from '@/lib/axios';
import { toast } from 'react-toastify';
import PropTypes from 'prop-types';

const CLOUDINARY_URL = 'https://api.cloudinary.com/v1_1/dohfbsepn/image/upload';
const CLOUDINARY_UPLOAD_PRESET = 'AroraOpticals';
const eyeFields = ['sphere', 'cylinder', 'axis', 'add'];
const pdValues = Array.from({ length: 35 }, (_, index) => String(23 + index * 0.5));
const sphereValues = Array.from({ length: 98 }, (_, index) => ((index - 48) * 0.25).toFixed(2));
const cylinderValues = Array.from({ length: 50 }, (_, index) => ((index - 24) * 0.25).toFixed(2));

const emptyPrescription = () => ({
  prescriptionName: '',
  prescriptionDate: '',
  prescriptionType: 'Distance',
  rightEye: { sphere: '', cylinder: '', axis: '', add: '' },
  leftEye: { sphere: '', cylinder: '', axis: '', add: '' },
  pupillaryDistance: { main: '', left: '', right: '', hasTwoValues: false },
  otherDetails: '',
  prescriptionImage: '',
  termsAccepted: false,
});

const toForm = (prescription) => {
  if (!prescription) return emptyPrescription();
  return {
    ...emptyPrescription(),
    ...prescription,
    rightEye: { ...emptyPrescription().rightEye, ...prescription.rightEye },
    leftEye: { ...emptyPrescription().leftEye, ...prescription.leftEye },
    pupillaryDistance: { ...emptyPrescription().pupillaryDistance, ...prescription.pupillaryDistance },
    termsAccepted: prescription.termsAccepted === true,
  };
};

const inputClass = 'w-full rounded-lg border border-gray-300 px-3 py-2 text-sm focus:border-gray-800 focus:outline-none focus:ring-1 focus:ring-gray-800';

export default function PrescriptionEditor({ prescription, onClose, onSaved }) {
  const [form, setForm] = useState(() => toForm(prescription));
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  const setField = (field, value) => setForm((current) => ({ ...current, [field]: value }));
  const setEyeField = (side, field, value) => setForm((current) => ({
    ...current,
    [side]: { ...current[side], [field]: value },
  }));
  const setPdField = (field, value) => setForm((current) => ({
    ...current,
    pupillaryDistance: { ...current.pupillaryDistance, [field]: value },
  }));

  const handleImageUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setError('Choose an image file.');
      return;
    }

    setUploading(true);
    setError('');
    try {
      const uploadData = new FormData();
      uploadData.append('file', file);
      uploadData.append('upload_preset', CLOUDINARY_UPLOAD_PRESET);
      const response = await axios.post(CLOUDINARY_URL, uploadData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setField('prescriptionImage', response.data.secure_url);
      toast.success('Prescription image uploaded.');
    } catch (uploadError) {
      setError(uploadError.response?.data?.error?.message || 'Image upload failed. Please try again.');
    } finally {
      setUploading(false);
      event.target.value = '';
    }
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!form.prescriptionName.trim() || !form.prescriptionDate || !form.termsAccepted) {
      setError('Enter a prescription name and date, and accept the terms before saving.');
      return;
    }

    setSaving(true);
    setError('');
    try {
      const request = prescription
        ? api.put(`/api/user/prescription/${prescription._id}`, form)
        : api.post('/api/user/prescription/add', form);
      const { data } = await request;
      if (!data.success) throw new Error(data.message || 'Could not save prescription.');
      if (data.warning) toast.warning(data.warning);
      else toast.success(prescription ? 'Prescription updated.' : 'Prescription saved.');
      onSaved(data.prescription);
    } catch (saveError) {
      setError(saveError.response?.data?.message || saveError.message || 'Could not save prescription.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-3 sm:p-6">
      <div className="max-h-[95vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-white shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-100 bg-white px-5 py-4">
          <h3 className="text-lg font-bold text-gray-900">{prescription ? 'Edit Prescription' : 'Add New Prescription'}</h3>
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-1 text-sm text-gray-500 hover:bg-gray-100">Close</button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-5 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-1 text-sm font-medium text-gray-700">
              Prescription name *
              <input className={inputClass} maxLength={100} value={form.prescriptionName} onChange={(e) => setField('prescriptionName', e.target.value)} required />
            </label>
            <label className="space-y-1 text-sm font-medium text-gray-700">
              Prescription date *
              <input className={inputClass} type="date" value={form.prescriptionDate} onChange={(e) => setField('prescriptionDate', e.target.value)} required />
            </label>
            <label className="space-y-1 text-sm font-medium text-gray-700">
              Prescription type
              <select className={inputClass} value={form.prescriptionType} onChange={(e) => setField('prescriptionType', e.target.value)}>
                {['Distance', 'Reading', 'Bifocal', 'Progressive', 'Computer', 'Mixed'].map((type) => <option key={type}>{type}</option>)}
              </select>
            </label>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-gray-800">Eye measurements</h4>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="text-left text-xs text-gray-500"><th className="py-2">Eye</th>{eyeFields.map((field) => <th key={field} className="px-2 py-2 capitalize">{field === 'add' ? 'ADD' : field.toUpperCase()}</th>)}</tr></thead>
                <tbody>
                  {['rightEye', 'leftEye'].map((side) => (
                    <tr key={side} className="border-t border-gray-100">
                      <td className="py-2 font-medium text-gray-700">{side === 'rightEye' ? 'Right (OD)' : 'Left (OS)'}</td>
                      {eyeFields.map((field) => (
                        <td key={field} className="px-2 py-2">
                          {field === 'sphere' || field === 'cylinder' ? (
                            <select
                              className={`${inputClass} min-w-20`}
                              value={form[side][field] === '' || form[side][field] == null ? '' : Number(form[side][field]).toFixed(2)}
                              onChange={(e) => setEyeField(side, field, e.target.value)}
                            >
                              <option value="">Select</option>
                              {(field === 'sphere' ? sphereValues : cylinderValues).map((value) => (
                                <option key={value} value={value}>{Number(value) > 0 ? `+${value}` : value}</option>
                              ))}
                            </select>
                          ) : (
                            <input
                              className={`${inputClass} min-w-20`}
                              type="number"
                              step={field === 'axis' ? '1' : '0.25'}
                              min={field === 'axis' ? '1' : '0.25'}
                              max={field === 'axis' ? '180' : '4'}
                              value={form[side][field] ?? ''}
                              onChange={(e) => setEyeField(side, field, e.target.value)}
                            />
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="mb-2 font-semibold text-gray-800">Pupillary distance (PD)</h4>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1 text-sm text-gray-700">Total PD<input className={inputClass} value={form.pupillaryDistance.main ?? ''} onChange={(e) => setPdField('main', e.target.value)} /></label>
              <label className="space-y-1 text-sm text-gray-700">
                Left PD
                <select className={inputClass} value={form.pupillaryDistance.left ?? ''} onChange={(e) => setPdField('left', e.target.value)}>
                  <option value="">Select left PD</option>
                  {pdValues.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
              <label className="space-y-1 text-sm text-gray-700">
                Right PD
                <select className={inputClass} value={form.pupillaryDistance.right ?? ''} onChange={(e) => setPdField('right', e.target.value)}>
                  <option value="">Select right PD</option>
                  {pdValues.map((value) => <option key={value} value={value}>{value}</option>)}
                </select>
              </label>
            </div>
          </div>

          <label className="block space-y-1 text-sm font-medium text-gray-700">
            Other details
            <textarea className={`${inputClass} resize-y`} maxLength={1000} rows={3} value={form.otherDetails ?? ''} onChange={(e) => setField('otherDetails', e.target.value)} />
          </label>

          <div>
            <label className="block text-sm font-semibold text-gray-700">Prescription image</label>
            {form.prescriptionImage && (
              <div className="mt-2 flex flex-wrap items-center gap-3">
                <img src={form.prescriptionImage} alt="Prescription attachment preview" className="h-24 w-24 rounded-lg border border-gray-200 object-contain" />
                <button type="button" onClick={() => setField('prescriptionImage', '')} className="text-sm font-medium text-red-600 hover:text-red-800">Remove image</button>
              </div>
            )}
            <label className="mt-2 inline-flex cursor-pointer items-center rounded-lg border border-gray-300 px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
              {uploading ? 'Uploading…' : form.prescriptionImage ? 'Replace image' : 'Upload image'}
              <input type="file" accept="image/*" className="sr-only" disabled={uploading || saving} onChange={handleImageUpload} />
            </label>
          </div>

          <label className="flex items-start gap-2 text-xs leading-5 text-gray-600">
            <input type="checkbox" className="mt-1 accent-gray-900" checked={form.termsAccepted} onChange={(e) => setField('termsAccepted', e.target.checked)} />
            I confirm these prescription details are correct and accept the prescription terms.
          </label>

          {error && <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

          <div className="flex justify-end gap-3 border-t border-gray-100 pt-4">
            <button type="button" onClick={onClose} className="rounded-lg border border-gray-200 px-4 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="submit" disabled={saving || uploading} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-60">
              {saving ? 'Saving…' : prescription ? 'Save changes' : 'Save prescription'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

PrescriptionEditor.propTypes = {
  prescription: PropTypes.object,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};
