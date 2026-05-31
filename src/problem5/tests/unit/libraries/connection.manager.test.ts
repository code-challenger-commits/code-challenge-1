import {
  closeDatabase,
  getDataSource,
  isDatabaseHealthy,
  resetDataSourceForTests,
} from '../../../src/libraries/database';

describe('connection.manager', () => {
  beforeEach(() => {
    resetDataSourceForTests();
  });

  afterEach(async () => {
    await closeDatabase();
    resetDataSourceForTests();
  });

  describe('getDataSource', () => {
    it('when database is not initialized should throw', () => {
      expect(() => getDataSource()).toThrow('Database not initialized');
    });
  });

  describe('isDatabaseHealthy', () => {
    it('when database is not initialized should return false', async () => {
      await expect(isDatabaseHealthy()).resolves.toBe(false);
    });
  });
});
