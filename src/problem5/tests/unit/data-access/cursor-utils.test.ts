import {
  decodeCursor,
  encodeCursor,
} from '../../../src/components/products/data-access/cursor-utils';
import { InvalidCursorError } from '../../../src/libraries/errors';

describe('Cursor Utils', () => {
  describe('encodeCursor', () => {
    it('should encode cursor data to base64url', () => {
      const date = new Date('2024-01-01T00:00:00Z');
      const id = '123e4567-e89b-12d3-a456-426614174000';

      const cursor = encodeCursor({ createdAt: date, id });

      expect(cursor).toBeTruthy();
      expect(typeof cursor).toBe('string');
      // Should be base64url (no +, /, or =)
      expect(cursor).not.toMatch(/[+/=]/);
    });

    it('should encode and decode round trip correctly', () => {
      const date = new Date('2024-01-01T12:34:56.789Z');
      const id = 'test-id-123';

      const cursor = encodeCursor({ createdAt: date, id });
      const decoded = decodeCursor(cursor);

      expect(decoded.id).toBe(id);
      expect(decoded.createdAt.toISOString()).toBe(date.toISOString());
    });

    it('should handle special characters in ID', () => {
      const date = new Date('2024-01-01T00:00:00Z');
      const id = 'id-with-special-chars_@#$';

      const cursor = encodeCursor({ createdAt: date, id });
      const decoded = decodeCursor(cursor);

      expect(decoded.id).toBe(id);
    });
  });

  describe('decodeCursor', () => {
    it('should decode valid cursor', () => {
      const date = new Date('2024-01-01T00:00:00Z');
      const id = 'test-id';
      const cursor = encodeCursor({ createdAt: date, id });

      const decoded = decodeCursor(cursor);

      expect(decoded.id).toBe(id);
      expect(decoded.createdAt).toEqual(date);
    });

    it('should throw InvalidCursorError for invalid base64', () => {
      expect(() => decodeCursor('not-valid-base64!!!')).toThrow(InvalidCursorError);
    });

    it('should throw InvalidCursorError for invalid JSON', () => {
      const invalidJson = Buffer.from('not json').toString('base64url');
      expect(() => decodeCursor(invalidJson)).toThrow(InvalidCursorError);
    });

    it('should throw InvalidCursorError for missing createdAt', () => {
      const missingCreatedAt = Buffer.from(JSON.stringify({ id: 'test' })).toString('base64url');
      expect(() => decodeCursor(missingCreatedAt)).toThrow(InvalidCursorError);
    });

    it('should throw InvalidCursorError for missing id', () => {
      const missingId = Buffer.from(
        JSON.stringify({ createdAt: new Date().toISOString() }),
      ).toString('base64url');
      expect(() => decodeCursor(missingId)).toThrow(InvalidCursorError);
    });

    it('should throw InvalidCursorError for invalid date', () => {
      const invalidDate = Buffer.from(
        JSON.stringify({ createdAt: 'not-a-date', id: 'test' }),
      ).toString('base64url');
      expect(() => decodeCursor(invalidDate)).toThrow(InvalidCursorError);
    });
  });
});
