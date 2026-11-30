import express from "express";
import {test,update, addToCart, removeFromCart, updateCartQuantity, addToWishlist, removeFromWishlist, getCartItems, getWishlistItems,
    addAddressToList, removeAddressFromList, editAddressInList, getOrders} from "../controllers/user.controller.js";
import { addPrescription, addPhotoPrescription, getPrescriptions, updatePrescription, deletePrescription } from "../controllers/prescription.controller.js";
import { getPolicy } from "../controllers/policy.controller.js";
import { authMiddleware } from "../middleware/auth.js";

const router = express.Router();

router.get('/test',test);
router.post('/update/:id',authMiddleware,update);
router.get('/get-policy/:id',getPolicy);

// Cart routes
router.post('/cart/add', addToCart);
router.post('/cart/remove', removeFromCart);
router.post('/cart/update-quantity', updateCartQuantity);
router.get('/cart/:userId', getCartItems);
router.post('/prescription/add', authMiddleware, addPrescription);
router.post('/prescription/add-photo', authMiddleware, addPhotoPrescription);
router.get('/prescription', authMiddleware, getPrescriptions);
router.get('/prescription/:userId', authMiddleware, getPrescriptions);
router.put('/prescription/:id', authMiddleware, updatePrescription);
router.delete('/prescription/:id', authMiddleware, deletePrescription);
// Wishlist routes
router.post('/wishlist/add', addToWishlist);
router.post('/wishlist/remove', removeFromWishlist);
router.get('/wishlist/:userId', getWishlistItems);

// Orders routes
router.get('/orders/:userId', authMiddleware, getOrders);

router.post('/address/add/:id', addAddressToList);
router.post('/address/remove/:id', removeAddressFromList);
router.post('/address/edit/:id', editAddressInList);

export default router;