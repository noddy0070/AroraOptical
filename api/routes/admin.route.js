import express from "express";
import {
  addProduct,
  getProducts,
  getSingleProduct,
  getProductsColor,
  updateProduct,
  deleteProduct,
  getAccessories,
  bulkAddProducts,
} from "../controllers/product.controller.js";
import {
  addAttributes,
  getAttributes,
  deleteAttribute,
  editAttribute,
} from "../controllers/attributes.controller.js";
import {
  getUsers,
  addUser,
  getUser,
  toggleBlockUser,
  deleteUser,
  adminUpdateUser,
} from "../controllers/user.controller.js";
import { addPolicy, updatePolicy, getPolicy } from "../controllers/policy.controller.js";
import { getAdminStats, getNotifications, markNotificationsRead, deleteNotification, deleteAllNotifications } from "../controllers/admin.controller.js";
import { authMiddleware } from "../middleware/auth.js";
import { verifyAdmin } from "../middleware/verifyAdmin.js";
import { authorize } from "../middleware/authorize.js";
import { ADMIN_ROLES, USER_MANAGER_ROLES } from "../utils/roles.js";
import { getUserOrderHistory } from "../controllers/order.controller.js";

const router = express.Router();

// Roles that can manage products and attributes (all admin roles)
const anyAdmin = ADMIN_ROLES;
const userManagers = USER_MANAGER_ROLES;

// ── Dashboard Stats ──────────────────────────────────────────────────────────
router.get("/stats", authMiddleware, authorize(...userManagers), getAdminStats);

// ── Notifications ────────────────────────────────────────────────────────────
router.get("/notifications",            authMiddleware, authorize(...userManagers), getNotifications);
router.put("/notifications/mark-read",  authMiddleware, authorize(...userManagers), markNotificationsRead);
router.delete("/notifications",         authMiddleware, authorize(...userManagers), deleteAllNotifications);
router.delete("/notifications/:id",     authMiddleware, authorize(...userManagers), deleteNotification);

// ── Products ─────────────────────────────────────────────────────────────────
router.post("/add-product",              authMiddleware, authorize(...anyAdmin), addProduct);
router.post("/bulk-add-products",        authMiddleware, authorize(...anyAdmin), bulkAddProducts);
router.delete("/delete-product/:id",     authMiddleware, authorize(...anyAdmin), deleteProduct);
router.post("/update-product/:id",       authMiddleware, authorize(...anyAdmin), updateProduct);
router.get("/get-products",              authMiddleware, authorize(...anyAdmin), getProducts);
router.get("/get-single-product/:attributeId", authMiddleware, authorize(...anyAdmin), getSingleProduct);
router.post("/get-products-color",       authMiddleware, authorize(...anyAdmin), getProductsColor);
router.get("/get-accessories",           authMiddleware, authorize(...anyAdmin), getAccessories);

// ── Attributes ───────────────────────────────────────────────────────────────
router.post("/add-attributes",           authMiddleware, authorize(...anyAdmin), addAttributes);
router.post("/edit-attributes",          authMiddleware, authorize(...anyAdmin), addProduct);
router.get("/get-attributes",            authMiddleware, authorize(...anyAdmin), getAttributes);
router.delete("/delete-attributes/:attributeId", authMiddleware, authorize(...anyAdmin), deleteAttribute);
router.put("/edit-attributes",           authMiddleware, authorize(...anyAdmin), editAttribute);

// ── User Management ──────────────────────────────────────────────────────────
router.get("/get-users",                 authMiddleware, authorize(...userManagers), getUsers);
router.post("/add-user",                 authMiddleware, authorize(...userManagers), addUser);
router.get("/get-user/:id",              authMiddleware, authorize(...userManagers), getUser);
router.post("/toggle-block-user/:id",    authMiddleware, authorize(...userManagers), toggleBlockUser);
router.put("/update-user/:id",           authMiddleware, authorize(...userManagers), adminUpdateUser);
router.delete("/delete-user/:id",        authMiddleware, authorize(...userManagers), deleteUser);
router.get("/users/:userId/orders",      authMiddleware, authorize(...userManagers), getUserOrderHistory);

// ── Policies ─────────────────────────────────────────────────────────────────
router.post("/add-cancellation-policy",  authMiddleware, authorize(...userManagers), addPolicy);
router.post("/update-policy/:id",        authMiddleware, authorize(...userManagers), updatePolicy);
router.get("/get-policy/:id",            authMiddleware, verifyAdmin, getPolicy);

export default router;
