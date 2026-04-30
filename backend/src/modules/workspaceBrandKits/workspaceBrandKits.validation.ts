const HEX_COLOR_REGEX = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

const sanitizeString = (
  value: unknown,
  field: string,
  maxLength: number,
  options?: { required?: boolean },
) => {
  if (typeof value !== "string") {
    if (options?.required) {
      throw new Error(`${field} is required`);
    }
    return null;
  }
  const next = value.trim();
  if (!next) {
    if (options?.required) {
      throw new Error(`${field} is required`);
    }
    return null;
  }
  if (next.length > maxLength) {
    throw new Error(`${field} must be at most ${maxLength} characters`);
  }
  return next;
};

export const sanitizeProfileName = (value: unknown) =>
  sanitizeString(value, "profileName", 120, { required: true }) as string;

export const sanitizeProfileHandle = (value: unknown) => {
  const sanitized = sanitizeString(value, "profileHandle", 80);
  if (!sanitized) {
    return null;
  }
  return sanitized.startsWith("@") ? sanitized : `@${sanitized}`;
};

export const sanitizeProfileImageUrl = (value: unknown) =>
  sanitizeString(value, "profileImageUrl", 2000);

export const sanitizeFontFamily = (value: unknown, field: string) =>
  sanitizeString(value, field, 120, { required: true }) as string;

export const sanitizeHexColor = (value: unknown, field: string) => {
  const sanitized = sanitizeString(value, field, 7, { required: true }) as string;
  if (!HEX_COLOR_REGEX.test(sanitized)) {
    throw new Error(`${field} must be a valid hex color`);
  }
  return sanitized.toLowerCase();
};
