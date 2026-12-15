/**
 * In-memory audit trail for completed check-ins.
 *
 * This repository is deliberately separate from the passenger seed data:
 * completing a check-in here must never make REF100/REF300 permanently
 * ineligible. Records are bounded so long-running test sessions do not grow
 * memory indefinitely.
 */
const MAX_RECORDS = 200;
const records = [];

export const checkinRepository = {
  save(record) {
    records.push(Object.freeze({ ...record }));
    if (records.length > MAX_RECORDS) {
      records.shift();
    }
    return { ...record };
  },

  listRecent() {
    return records.map((record) => ({ ...record }));
  },

  clear() {
    records.length = 0;
  },

  get size() {
    return records.length;
  },
};
