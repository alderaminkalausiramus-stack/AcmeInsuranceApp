import * as Sentry from '@sentry/react';

export type LogLevel = 'info' | 'warn' | 'error';

export interface LogEntry {
  timestamp: string;
  level: LogLevel;
  message: string;
  context?: Record<string, unknown>;
}

/**
 * HIPAA Safe Harbor / PHI fields that must never leave the client unredacted.
 */
export const SENSITIVE_KEYS = new Set([
  'name',
  'author',
  'email',
  'phone',
  'address',
  'ssn',
  'title',
  'summary',
  'detailedStatement',
  'policyNumber',
]);

export const REDACTED_VALUE = '[REDACTED]';

const EMAIL_PATTERN = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
const PHONE_PATTERN = /(?:\+?1[-.\s]?)?\(?\d{3}\)?[-.\s]?\d{3}[-.\s]?\d{4}/g;
const POLICY_PATTERN = /POL-[A-Z]{3}-\d+/g;

/**
 * Redacts common structured PII/PHI patterns (emails, phone numbers, policy numbers)
 * embedded inside free-text strings.
 */
export function redactString(input: string): string {
  return input
    .replace(EMAIL_PATTERN, '[REDACTED_EMAIL]')
    .replace(PHONE_PATTERN, '[REDACTED_PHONE]')
    .replace(POLICY_PATTERN, '[REDACTED_POLICY]');
}

/**
 * Sanitizes log metadata before emitting to console or telemetry sinks.
 */
export function redactPII(value: unknown): unknown {
  if (typeof value === 'string') {
    return redactString(value);
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  const sanitized: Record<string, unknown> = { ...(value as Record<string, unknown>) };
  for (const key of Object.keys(sanitized)) {
    if (SENSITIVE_KEYS.has(key)) {
      sanitized[key] = REDACTED_VALUE;
    } else if (typeof sanitized[key] === 'string') {
      sanitized[key] = redactString(sanitized[key] as string);
    }
  }

  return sanitized;
}

export function formatLogEntry(
  level: LogLevel,
  message: string,
  context?: Record<string, unknown>
): LogEntry {
  return {
    timestamp: new Date().toISOString(),
    level,
    message: redactString(message),
    context: context ? (redactPII(context) as Record<string, unknown>) : undefined,
  };
}

function emitLog(level: LogLevel, message: string, context?: Record<string, unknown>): LogEntry {
  const entry = formatLogEntry(level, message, context);

  Sentry.addBreadcrumb({
    category: 'app.logger',
    level: level === 'warn' ? 'warning' : level,
    message: entry.message,
    data: entry.context,
  });

  if (level === 'error') {
    Sentry.logger.error(entry.message, entry.context);
  } else if (level === 'warn') {
    Sentry.logger.warn(entry.message, entry.context);
  } else {
    Sentry.logger.info(entry.message, entry.context);
  }

  void Sentry.flush().catch(() => {});

  return entry;
}

export const logger = {
  info(message: string, context?: Record<string, unknown>): LogEntry {
    return emitLog('info', message, context);
  },
  warn(message: string, context?: Record<string, unknown>): LogEntry {
    return emitLog('warn', message, context);
  },
  error(message: string, context?: Record<string, unknown>): LogEntry {
    return emitLog('error', message, context);
  },
};
