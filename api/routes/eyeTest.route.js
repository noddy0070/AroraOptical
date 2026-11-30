import express from 'express';
import { authMiddleware } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';
import {
  getAvailableTimeSlots,
  bookEyeTest,
  getAllEyeTests,
  getUserEyeTests,
  updateEyeTestStatus,
  getEyeTestDetails,
  cancelEyeTest
} from '../controllers/eyeTest.controller.js';

const router = express.Router();

// Public routes
router.get('/available-slots', getAvailableTimeSlots);

// Protected routes (require user authentication)
router.post('/book',  bookEyeTest);
router.get('/user-tests',authMiddleware,  getUserEyeTests);
router.get('/details/:id' , authMiddleware, getEyeTestDetails);
router.put('/cancel/:id', authMiddleware, cancelEyeTest);

// Admin routes
router.get('/all',authMiddleware, authorize('admin', 'super-admin'), getAllEyeTests);
router.put('/status/:id',authMiddleware, authorize('admin', 'super-admin'), updateEyeTestStatus);

export default router; 