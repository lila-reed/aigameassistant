import { getSqliteManager, registerSqliteExtension } from '../../lilanode/server/scripts/sqlite/sqlite_manager.js';
import type { SqliteDatabase } from '../../lilanode/server/scripts/sqlite/connection_types.js';

const EXTENSION = 'qwen_voices';
export interface QwenVoice { id: string; name: string; model: string; keyId: number }

class QwenVoices {
  constructor(private readonly db: SqliteDatabase) {}
  initialize() {
    this.db.exec(`CREATE TABLE IF NOT EXISTS qwen_voices (
      id TEXT NOT NULL, name TEXT NOT NULL, model TEXT NOT NULL,
      key_id INTEGER NOT NULL REFERENCES model_api_keys(id) ON DELETE CASCADE,
      PRIMARY KEY(key_id, id)
    )`);
  }
  list(keyId?: number): QwenVoice[] {
    const sql = keyId === undefined
      ? 'SELECT id,name,model,key_id AS keyId FROM qwen_voices ORDER BY key_id,id'
      : 'SELECT id,name,model,key_id AS keyId FROM qwen_voices WHERE key_id=? ORDER BY id';
    return (keyId === undefined ? this.db.prepare(sql).all() : this.db.prepare(sql).all(keyId)) as QwenVoice[];
  }
  save(keyId: number, voice: Omit<QwenVoice, 'keyId'>) {
    this.db.prepare('INSERT INTO qwen_voices(id,name,model,key_id) VALUES(?,?,?,?) ON CONFLICT(key_id,id) DO UPDATE SET name=excluded.name,model=excluded.model')
      .run(voice.id, voice.name, voice.model, keyId);
  }
  reset() { this.db.exec('DROP TABLE IF EXISTS qwen_voices'); }
}

registerSqliteExtension(EXTENSION, db => new QwenVoices(db));
export function listQwenVoices(keyId?: number) { return getSqliteManager().extension<QwenVoices>(EXTENSION).list(keyId); }
export function saveQwenVoice(keyId: number, voice: Omit<QwenVoice, 'keyId'>) { getSqliteManager().extension<QwenVoices>(EXTENSION).save(keyId, voice); }
