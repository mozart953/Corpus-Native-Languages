import { Router } from "express";
import { siteImageController } from "../controllers/site-image.controller.js";
import { requireAuth } from "../middlewares/auth.guard.js";
import { requireRole } from "../middlewares/role.guard.js";
import { validate } from "../middlewares/validate.js";
import { writeLimiter } from "../middlewares/rate-limit.js";
import { brandIconUpload, homeImageUpload } from "../middlewares/upload.js";
import { homeImageUpdateValidator } from "../validators/site-image.validator.js";

export const siteImageRoutes = Router();

// Public reads: every visitor needs the images chosen by the admin.
siteImageRoutes.get("/home-image", siteImageController.getHomeImage);
siteImageRoutes.get("/brand-icon", siteImageController.getBrandIcon);

// Admin-only writes. The public pages never expose these controls.
siteImageRoutes.put(
  "/home-image",
  requireAuth,
  requireRole("admin"),
  writeLimiter,
  homeImageUpload.single("image"),
  homeImageUpdateValidator,
  validate,
  siteImageController.uploadHomeImage,
);

siteImageRoutes.delete(
  "/home-image",
  requireAuth,
  requireRole("admin"),
  writeLimiter,
  siteImageController.removeHomeImage,
);

siteImageRoutes.put(
  "/brand-icon",
  requireAuth,
  requireRole("admin"),
  writeLimiter,
  brandIconUpload.single("image"),
  homeImageUpdateValidator,
  validate,
  siteImageController.uploadBrandIcon,
);

siteImageRoutes.delete(
  "/brand-icon",
  requireAuth,
  requireRole("admin"),
  writeLimiter,
  siteImageController.removeBrandIcon,
);
