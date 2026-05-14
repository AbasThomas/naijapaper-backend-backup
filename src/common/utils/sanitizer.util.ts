/**
 * Input Sanitization Utilities
 * Prevents XSS attacks and ensures data integrity
 */

/**
 * Sanitize HTML content - removes potentially dangerous tags and attributes
 * @param html - Raw HTML string
 * @returns Sanitized HTML string
 */
export function sanitizeHtml(html: string): string {
  if (!html) return '';

  // Remove script tags and their content
  let sanitized = html.replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '');

  // Remove event handlers (onclick, onerror, etc.)
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*["'][^"']*["']/gi, '');
  sanitized = sanitized.replace(/\s*on\w+\s*=\s*[^\s>]*/gi, '');

  // Remove javascript: protocol
  sanitized = sanitized.replace(/javascript:/gi, '');

  // Remove data: protocol (can be used for XSS)
  sanitized = sanitized.replace(/data:text\/html/gi, '');

  // Remove iframe tags
  sanitized = sanitized.replace(/<iframe\b[^<]*(?:(?!<\/iframe>)<[^<]*)*<\/iframe>/gi, '');

  // Remove object and embed tags
  sanitized = sanitized.replace(/<(object|embed)\b[^<]*(?:(?!<\/\1>)<[^<]*)*<\/\1>/gi, '');

  // Remove style tags (can contain javascript)
  sanitized = sanitized.replace(/<style\b[^<]*(?:(?!<\/style>)<[^<]*)*<\/style>/gi, '');

  return sanitized.trim();
}

/**
 * Sanitize plain text - removes HTML tags and special characters
 * @param text - Raw text string
 * @returns Sanitized plain text
 */
export function sanitizePlainText(text: string): string {
  if (!text) return '';

  // Remove all HTML tags
  let sanitized = text.replace(/<[^>]*>/g, '');

  // Decode HTML entities
  sanitized = sanitized
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  // Remove null bytes
  sanitized = sanitized.replace(/\0/g, '');

  return sanitized.trim();
}

/**
 * Sanitize markdown content - allows safe markdown but removes dangerous HTML
 * @param markdown - Raw markdown string
 * @returns Sanitized markdown string
 */
export function sanitizeMarkdown(markdown: string): string {
  if (!markdown) return '';

  // First sanitize any embedded HTML
  let sanitized = sanitizeHtml(markdown);

  // Remove dangerous markdown patterns
  // Remove HTML comments
  sanitized = sanitized.replace(/<!--[\s\S]*?-->/g, '');

  // Remove reference-style links with javascript:
  sanitized = sanitized.replace(/\[([^\]]+)\]:\s*javascript:/gi, '[$1]: ');

  return sanitized.trim();
}

/**
 * Validate and sanitize email address
 * @param email - Email address
 * @returns Sanitized email or null if invalid
 */
export function sanitizeEmail(email: string): string | null {
  if (!email) return null;

  const sanitized = email.trim().toLowerCase();
  const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

  return emailRegex.test(sanitized) ? sanitized : null;
}

/**
 * Validate and sanitize phone number (Nigerian format)
 * @param phone - Phone number
 * @returns Sanitized phone number or null if invalid
 */
export function sanitizePhone(phone: string): string | null {
  if (!phone) return null;

  // Remove all non-digit characters
  let sanitized = phone.replace(/\D/g, '');

  // Handle Nigerian phone numbers
  // Format: +234XXXXXXXXXX or 0XXXXXXXXXX
  if (sanitized.startsWith('234')) {
    sanitized = '+' + sanitized;
  } else if (sanitized.startsWith('0') && sanitized.length === 11) {
    sanitized = '+234' + sanitized.substring(1);
  } else if (sanitized.length === 10) {
    sanitized = '+234' + sanitized;
  }

  // Validate format
  const phoneRegex = /^\+234[789]\d{9}$/;
  return phoneRegex.test(sanitized) ? sanitized : null;
}

/**
 * Sanitize URL - ensures it's a valid HTTP/HTTPS URL
 * @param url - URL string
 * @returns Sanitized URL or null if invalid
 */
export function sanitizeUrl(url: string): string | null {
  if (!url) return null;

  try {
    const parsed = new URL(url);
    
    // Only allow http and https protocols
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    return parsed.toString();
  } catch {
    return null;
  }
}

/**
 * Truncate text to a maximum length
 * @param text - Text to truncate
 * @param maxLength - Maximum length
 * @param suffix - Suffix to add if truncated (default: '...')
 * @returns Truncated text
 */
export function truncateText(text: string, maxLength: number, suffix = '...'): string {
  if (!text || text.length <= maxLength) return text;
  return text.substring(0, maxLength - suffix.length) + suffix;
}

/**
 * Validate and sanitize username
 * @param username - Username
 * @returns Sanitized username or null if invalid
 */
export function sanitizeUsername(username: string): string | null {
  if (!username) return null;

  const sanitized = username.trim();
  
  // Username rules: 3-30 characters, alphanumeric, underscore, hyphen
  const usernameRegex = /^[a-zA-Z0-9_-]{3,30}$/;
  
  return usernameRegex.test(sanitized) ? sanitized : null;
}

/**
 * Escape SQL LIKE pattern special characters
 * @param pattern - LIKE pattern
 * @returns Escaped pattern
 */
export function escapeLikePattern(pattern: string): string {
  if (!pattern) return '';
  return pattern.replace(/[%_\\]/g, '\\$&');
}
