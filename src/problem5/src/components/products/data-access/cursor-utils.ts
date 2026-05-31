import { InvalidCursorError } from '../../../libraries/errors';

export interface CursorData {
  createdAt: Date;
  id: string;
}

/**
 * Encode cursor data to base64url string for pagination
 */
export function encodeCursor(data: CursorData): string {
  try {
    const payload = JSON.stringify({
      createdAt: data.createdAt.toISOString(),
      id: data.id,
    });
    return Buffer.from(payload).toString('base64url');
  } catch {
    throw new InvalidCursorError();
  }
}

/**
 * Decode base64url cursor string back to cursor data
 */
export function decodeCursor(cursor: string): CursorData {
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf-8');
    const parsed = JSON.parse(decoded);

    if (!parsed.createdAt || !parsed.id) {
      throw new InvalidCursorError();
    }

    const createdAt = new Date(parsed.createdAt);
    if (isNaN(createdAt.getTime())) {
      throw new InvalidCursorError();
    }

    return {
      createdAt,
      id: parsed.id,
    };
  } catch (error) {
    if (error instanceof InvalidCursorError) {
      throw error;
    }
    throw new InvalidCursorError();
  }
}
