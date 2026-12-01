import { unlink } from "node:fs/promises";
import { ApiError } from "../utils/ApiError.js";
import { siteImageRepository } from "../repositories/site-image.repository.js";
import { auditService } from "./audit.service.js";
import {
  assertImageSignature,
  resolveStoredFile,
} from "../middlewares/upload.js";
import { uploadUrlPrefix } from "../config/uploads.js";

const HOME_IMAGE_KEY = "home-hero";
const BRAND_ICON_KEY = "brand-icon";

const HOME_ACTIONS = {
  added: "home_image_added",
  replaced: "home_image_replaced",
  altUpdated: "home_image_alt_updated",
  removed: "home_image_removed",
};

const BRAND_ACTIONS = {
  added: "brand_icon_added",
  replaced: "brand_icon_replaced",
  altUpdated: "brand_icon_replaced",
  removed: "brand_icon_removed",
};

function toPublic(row) {
  if (!row) return null;

  return {
    url: row.url,
    alt: row.alt,
    mimeType: row.mimeType,
    size: row.size,
    updatedAt: row.updatedAt,
  };
}

async function removeStoredFile(fileName) {
  const fullPath = resolveStoredFile(fileName);
  if (!fullPath) return;

  try {
    await unlink(fullPath);
  } catch (error) {
    if (error?.code !== "ENOENT") {
      console.warn("[api] Could not remove site image file:", error.message);
    }
  }
}

async function recordAudit(key, action, actor, snapshot) {
  try {
    await auditService.record({
      entityType: "site_image",
      entityId: key,
      action,
      actor,
      snapshot,
    });
  } catch (error) {
    // The image is already stored; a log failure should not undo that.
    console.warn("[api] Could not write site image audit entry:", error.message);
  }
}

async function getImage(key) {
  return toPublic(await siteImageRepository.findByKey(key));
}

async function saveImage({ key, file, alt = null, actor = null, actions }) {
  if (!file) {
    const existing = await siteImageRepository.findByKey(key);
    if (!existing) {
      throw ApiError.badRequest("Choose an image to upload.");
    }

    const saved = await siteImageRepository.update({
      key,
      data: { alt: alt?.trim() || null },
    });

    await recordAudit(key, actions.altUpdated, actor, {
      url: saved.url,
      alt: saved.alt,
    });

    return toPublic(saved);
  }

  try {
    await assertImageSignature(file.path, file.mimetype);
  } catch (error) {
    await removeStoredFile(file.filename);
    throw error;
  }

  const previous = await siteImageRepository.findByKey(key);

  let saved;
  try {
    saved = await siteImageRepository.upsert({
      key,
      data: {
        url: `${uploadUrlPrefix}/${file.filename}`,
        fileName: file.filename,
        mimeType: file.mimetype,
        size: file.size,
        alt: alt?.trim() || null,
        updatedById: actor?.id ?? null,
      },
    });
  } catch (error) {
    await removeStoredFile(file.filename);
    throw error;
  }

  if (previous && previous.fileName !== saved.fileName) {
    await removeStoredFile(previous.fileName);
  }

  await recordAudit(key, previous ? actions.replaced : actions.added, actor, {
    url: saved.url,
    alt: saved.alt,
    mimeType: saved.mimeType,
    size: saved.size,
    previousUrl: previous?.url ?? null,
  });

  return toPublic(saved);
}

async function removeImage({ key, actor = null, action }) {
  const previous = await siteImageRepository.findByKey(key);
  if (!previous) return { removed: false };

  await siteImageRepository.deleteByKey(key);
  await removeStoredFile(previous.fileName);
  await recordAudit(key, action, actor, {
    url: previous.url,
    alt: previous.alt,
    mimeType: previous.mimeType,
    size: previous.size,
  });

  return { removed: true };
}

export const siteImageService = {
  async getHomeImage() {
    return getImage(HOME_IMAGE_KEY);
  },

  async saveHomeImage({ file, alt = null, actor = null }) {
    return saveImage({
      key: HOME_IMAGE_KEY,
      file,
      alt,
      actor,
      actions: HOME_ACTIONS,
    });
  },

  async removeHomeImage({ actor = null } = {}) {
    return removeImage({
      key: HOME_IMAGE_KEY,
      actor,
      action: HOME_ACTIONS.removed,
    });
  },

  async getBrandIcon() {
    return getImage(BRAND_ICON_KEY);
  },

  async saveBrandIcon({ file, actor = null }) {
    return saveImage({
      key: BRAND_ICON_KEY,
      file,
      actor,
      actions: BRAND_ACTIONS,
    });
  },

  async removeBrandIcon({ actor = null } = {}) {
    return removeImage({
      key: BRAND_ICON_KEY,
      actor,
      action: BRAND_ACTIONS.removed,
    });
  },
};
