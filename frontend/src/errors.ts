export interface ApiValidationDetail {
  field: string;
  message: string;
}

export interface ApiErrorInfo {
  code: string;
  message: string;
  details: ApiValidationDetail[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

export function getApiError(
  error: unknown,
  fallbackMessage = 'Не удалось выполнить запрос',
): ApiErrorInfo {
  if (isRecord(error) && isRecord(error.error)) {
    const body = error.error;
    const code = typeof body.code === 'string' ? body.code : 'unknown_error';
    const message = typeof body.message === 'string' ? body.message : fallbackMessage;
    const details: ApiValidationDetail[] = [];
    if (Array.isArray(body.details)) {
      for (const item of body.details) {
        if (
          isRecord(item) &&
          typeof item.field === 'string' &&
          typeof item.message === 'string'
        ) {
          details.push({ field: item.field, message: item.message });
        }
      }
    }
    return { code, message, details };
  }
  return { code: 'network_error', message: fallbackMessage, details: [] };
}

export function detailsToFieldErrors(
  details: ApiValidationDetail[],
): Record<string, string> {
  const errors: Record<string, string> = {};
  for (const detail of details) {
    if (!errors[detail.field]) {
      errors[detail.field] = detail.message;
    }
  }
  return errors;
}
