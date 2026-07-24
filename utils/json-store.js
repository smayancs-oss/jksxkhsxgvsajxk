const { readFile, writeFile, rename, mkdir } = require('fs/promises');
const { existsSync }                          = require('fs');
const { dirname }                             = require('path');
const { randomUUID }                          = require('crypto');

/**
 * Async JSON flat-file store with:
 * - Atomic writes (.tmp → rename) — no corrupt state on crash
 * - Write queue — concurrent writes never interleave
 * - Full CRUD: create, findById, findOneWhere, findWhere, update, delete, deleteWhere
 *
 * Data shape: Array of objects, each with a unique `id` field.
 */
class JsonStore {
  constructor(filePath) {
    this.filePath = filePath;
    this._queue   = Promise.resolve();
  }

  // ── Low-level I/O ─────────────────────────────────────────

  async _read() {
    try {
      if (!existsSync(this.filePath)) return [];
      const raw = await readFile(this.filePath, 'utf-8');
      return JSON.parse(raw);
    } catch {
      return [];
    }
  }

  async _write(data) {
    const tmp = this.filePath + '.tmp';
    await mkdir(dirname(this.filePath), { recursive: true });
    await writeFile(tmp, JSON.stringify(data, null, 2), 'utf-8');
    await rename(tmp, this.filePath); // atomic swap
  }

  _enqueue(fn) {
    this._queue = this._queue.then(fn).catch(fn);
    return this._queue;
  }

  // ── Read operations (no queue needed) ────────────────────

  async findById(id) {
    const all = await this._read();
    return all.find(r => r.id === id) ?? null;
  }

  async findOneWhere(predicate) {
    const all = await this._read();
    return all.find(predicate) ?? null;
  }

  async findWhere(predicate) {
    const all = await this._read();
    return all.filter(predicate);
  }

  async all() {
    return this._read();
  }

  // ── Write operations (queued for safety) ─────────────────

  async create(data) {
    return this._enqueue(async () => {
      const all    = await this._read();
      const record = { id: data.id || randomUUID(), ...data };
      all.push(record);
      await this._write(all);
      return record;
    });
  }

  async update(id, changes) {
    return this._enqueue(async () => {
      const all   = await this._read();
      let updated = null;
      const next  = all.map(r => {
        if (r.id === id) {
          updated = { ...r, ...changes };
          return updated;
        }
        return r;
      });
      if (!updated) return null;
      await this._write(next);
      return updated;
    });
  }

  /**
   * Atomic read-modify-write: the updater function receives the current
   * record and returns the new one, all inside the same queued operation.
   * Unlike update(id, changes) — where a caller reads a record, computes
   * new field values, then calls update() separately — this closes the gap
   * between read and write, so two concurrent callers can't both read the
   * same stale state and have one silently overwrite the other's change
   * (e.g. two users clicking "Enter Giveaway" at the same instant).
   * Returns null if no record with that id exists.
   */
  async updateWith(id, updater) {
    return this._enqueue(async () => {
      const all   = await this._read();
      let updated = null;
      const next  = all.map(r => {
        if (r.id === id) {
          updated = updater(r);
          return updated;
        }
        return r;
      });
      if (!updated) return null;
      await this._write(next);
      return updated;
    });
  }

  async delete(id) {
    return this._enqueue(async () => {
      const all  = await this._read();
      const next = all.filter(r => r.id !== id);
      await this._write(next);
      return all.length - next.length;
    });
  }

  async deleteWhere(predicate) {
    return this._enqueue(async () => {
      const all  = await this._read();
      const next = all.filter(r => !predicate(r));
      await this._write(next);
      return all.length - next.length;
    });
  }

  async upsertWhere(predicate, data) {
    return this._enqueue(async () => {
      const all     = await this._read();
      const idx     = all.findIndex(predicate);
      let   record;
      if (idx >= 0) {
        record  = { ...all[idx], ...data };
        all[idx] = record;
      } else {
        record = { id: data.id || randomUUID(), ...data };
        all.push(record);
      }
      await this._write(all);
      return record;
    });
  }
}

module.exports = { JsonStore };
