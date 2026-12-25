import express from 'express';
import {
  checkConnection,
  getGoogleStatus,
  listProducts,
  getStatus,
  removeOne,
  syncAll,
  syncOne,
  syncSelected,
  updateOne,
} from '../controllers/googleMerchant.controller.js';
import { authMiddleware } from '../middleware/auth.js';
import { authorize } from '../middleware/authorize.js';
import { ADMIN_ROLES, USER_MANAGER_ROLES } from '../utils/roles.js';

const router = express.Router();

const productAdmin = [authMiddleware, authorize(...ADMIN_ROLES)];
const fullAdmin = [authMiddleware, authorize(...USER_MANAGER_ROLES)];

router.get('/connection', fullAdmin, checkConnection);
router.get('/products/status', productAdmin, getStatus);
router.get('/products/:id/google-status', productAdmin, getGoogleStatus);
router.get('/products', productAdmin, listProducts);
router.post('/products/sync', productAdmin, syncOne);
router.post('/products/sync-selected', productAdmin, syncSelected);
router.post('/products/sync-all', fullAdmin, syncAll);
router.put('/products/:id/sync', productAdmin, updateOne);
router.delete('/products/:id', productAdmin, removeOne);

export default router;
