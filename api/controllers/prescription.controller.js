import mongoose from 'mongoose';
import User from '../models/user.model.js';
import Prescription from '../models/prescription.model.js';
import { deleteCloudinaryImageByUrl } from '../utils/cloudinary.js';
import { buildPrescriptionData } from '../utils/prescriptionData.js';

const isValidImageUrl = (value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return ['http:', 'https:'].includes(url.protocol);
  } catch {
    return false;
  }
};

const sendPrescriptionError = (res, error, action) => {
  if (error.name === 'ValidationError' || error.name === 'CastError' || error.message.startsWith('Prescription') || error.message.startsWith('Invalid prescription') || error.message.startsWith('Please accept')) {
    return res.status(400).json({ success: false, message: error.message });
  }

  console.error(`${action} prescription error:`, error);
  return res.status(500).json({ success: false, message: `Failed to ${action} prescription` });
};

export const addPrescription = async (req, res) => {
  try {
    const prescriptionData = buildPrescriptionData(req.body);
    if (!isValidImageUrl(prescriptionData.prescriptionImage)) {
      return res.status(400).json({ success: false, message: 'Prescription image must be a valid URL.' });
    }

    const prescription = await Prescription.create({
      ...prescriptionData,
      source: 'Manual Entry',
      userId: req.user.id,
    });

    await User.updateOne(
      { _id: req.user.id },
      { $push: { prescriptions: { prescriptionId: prescription._id } } }
    );

    return res.status(201).json({
      success: true,
      prescription,
      prescriptionId: prescription._id,
      message: 'Prescription added successfully',
    });
  } catch (error) {
    return sendPrescriptionError(res, error, 'add');
  }
};

export const addPhotoPrescription = async (req, res) => {
  try {
    const { prescriptionImage } = req.body;
    if (!isValidImageUrl(prescriptionImage) || !prescriptionImage) {
      return res.status(400).json({ success: false, message: 'A valid prescription image URL is required.' });
    }

    const today = new Date();
    const prescription = await Prescription.create({
      userId: req.user.id,
      prescriptionName: `Photo Upload - ${today.toLocaleDateString('en-IN')}`,
      prescriptionDate: today.toISOString().slice(0, 10),
      prescriptionImage,
      termsAccepted: true,
      source: 'Image Upload',
    });

    await User.updateOne(
      { _id: req.user.id },
      { $push: { prescriptions: { prescriptionId: prescription._id } } }
    );

    return res.status(201).json({
      success: true,
      prescription,
      prescriptionId: prescription._id,
      message: 'Photo prescription saved',
    });
  } catch (error) {
    return sendPrescriptionError(res, error, 'add');
  }
};

export const getPrescriptions = async (req, res) => {
  try {
    if (req.params.userId && req.params.userId !== String(req.user.id)) {
      return res.status(403).json({ success: false, message: 'You can only view your own prescriptions.' });
    }

    const prescriptions = await Prescription.find({ userId: req.user.id }).sort({ prescriptionDate: -1 });
    return res.status(200).json({ success: true, prescriptions });
  } catch (error) {
    console.error('Get prescriptions error:', error);
    return res.status(500).json({ success: false, message: 'Failed to get prescriptions' });
  }
};

export const updatePrescription = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid prescription ID.' });
  }

  try {
    const prescription = await Prescription.findOne({ _id: id, userId: req.user.id });
    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    const updatedData = buildPrescriptionData(req.body, prescription);
    if (!isValidImageUrl(updatedData.prescriptionImage)) {
      return res.status(400).json({ success: false, message: 'Prescription image must be a valid URL.' });
    }

    const previousImage = prescription.prescriptionImage;
    prescription.set(updatedData);
    await prescription.save();

    let cleanupWarning;
    if (previousImage && previousImage !== prescription.prescriptionImage) {
      try {
        await deleteCloudinaryImageByUrl(previousImage);
      } catch (error) {
        console.error('Failed to clean up replaced prescription image:', error);
        cleanupWarning = 'Prescription updated, but its previous image could not be removed.';
      }
    }

    return res.status(200).json({
      success: true,
      prescription,
      message: 'Prescription updated successfully',
      ...(cleanupWarning ? { warning: cleanupWarning } : {}),
    });
  } catch (error) {
    return sendPrescriptionError(res, error, 'update');
  }
};

export const deletePrescription = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return res.status(400).json({ success: false, message: 'Invalid prescription ID.' });
  }

  try {
    const prescription = await Prescription.findOne({ _id: id, userId: req.user.id });
    if (!prescription) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    await deleteCloudinaryImageByUrl(prescription.prescriptionImage);
    await Prescription.deleteOne({ _id: prescription._id, userId: req.user.id });
    await User.updateOne(
      { _id: req.user.id },
      { $pull: { prescriptions: { prescriptionId: prescription._id } } }
    );

    return res.status(200).json({ success: true, message: 'Prescription deleted successfully' });
  } catch (error) {
    return sendPrescriptionError(res, error, 'delete');
  }
};
