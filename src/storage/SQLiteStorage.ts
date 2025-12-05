import sqlite3InitModule from '@sqlite.org/sqlite-wasm'

export interface StoredMessage {
  id: string
  timestamp: number
  sender_email: string
  message_type: 'text' | 'image' | 'video' | 'file'
  content: Uint8Array // Encrypted binary content
  search_text?: string // Decrypted text for FTS
  file_name?: string
}

let db: any = null
let sqlite3: any = null

export class SQLiteStorage {
  private initialized = false

  async initialize() {
    if (this.initialized) return

    try {
      sqlite3 = await sqlite3InitModule({
        print: console.log,
        printErr: console.error,
      })

      // Use OPFS if available, fall back to memory
      if ('opfs' in sqlite3) {
        db = new sqlite3.oo1.OpfsDb('/chat-app.db')
        console.log('Using OPFS for SQLite storage')
      } else {
        db = new sqlite3.oo1.DB('/chat-app.db', 'ct')
        console.log('Using in-memory SQLite storage (OPFS not available)')
      }

      // Create tables
      db.exec(`
        CREATE TABLE IF NOT EXISTS messages (
          id TEXT PRIMARY KEY,
          timestamp INTEGER NOT NULL,
          sender_email TEXT NOT NULL,
          message_type TEXT NOT NULL,
          content BLOB NOT NULL,
          search_text TEXT,
          file_name TEXT
        );

        CREATE INDEX IF NOT EXISTS idx_messages_timestamp ON messages(timestamp DESC);

        -- Create FTS5 virtual table for full-text search
        CREATE VIRTUAL TABLE IF NOT EXISTS messages_fts USING fts5(
          id UNINDEXED,
          search_text,
          content=messages,
          content_rowid=rowid
        );

        -- Triggers to keep FTS table in sync
        CREATE TRIGGER IF NOT EXISTS messages_ai AFTER INSERT ON messages BEGIN
          INSERT INTO messages_fts(rowid, id, search_text)
          VALUES (new.rowid, new.id, new.search_text);
        END;

        CREATE TRIGGER IF NOT EXISTS messages_ad AFTER DELETE ON messages BEGIN
          DELETE FROM messages_fts WHERE rowid = old.rowid;
        END;

        CREATE TRIGGER IF NOT EXISTS messages_au AFTER UPDATE ON messages BEGIN
          UPDATE messages_fts SET search_text = new.search_text WHERE rowid = new.rowid;
        END;
      `)

      this.initialized = true
      console.log('SQLite storage initialized')
    } catch (error) {
      console.error('Failed to initialize SQLite:', error)
      throw error
    }
  }

  async saveMessage(message: StoredMessage): Promise<void> {
    if (!this.initialized || !db) {
      throw new Error('SQLite not initialized')
    }

    const stmt = db.prepare(`
      INSERT INTO messages (id, timestamp, sender_email, message_type, content, search_text, file_name)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `)

    try {
      stmt.bind([
        message.id,
        message.timestamp,
        message.sender_email,
        message.message_type,
        message.content,
        message.search_text || null,
        message.file_name || null,
      ])
      stmt.step()
    } finally {
      stmt.finalize()
    }
  }

  async getMessages(limit: number = 100, offset: number = 0): Promise<StoredMessage[]> {
    if (!this.initialized || !db) {
      throw new Error('SQLite not initialized')
    }

    const messages: StoredMessage[] = []
    const stmt = db.prepare(`
      SELECT id, timestamp, sender_email, message_type, content, search_text, file_name
      FROM messages
      ORDER BY timestamp DESC
      LIMIT ? OFFSET ?
    `)

    try {
      stmt.bind([limit, offset])
      while (stmt.step()) {
        const row = stmt.get({})
        messages.push({
          id: row.id,
          timestamp: row.timestamp,
          sender_email: row.sender_email,
          message_type: row.message_type,
          content: new Uint8Array(row.content),
          search_text: row.search_text,
          file_name: row.file_name,
        })
      }
    } finally {
      stmt.finalize()
    }

    return messages
  }

  async searchMessages(query: string, limit: number = 50): Promise<StoredMessage[]> {
    if (!this.initialized || !db) {
      throw new Error('SQLite not initialized')
    }

    const messages: StoredMessage[] = []
    const stmt = db.prepare(`
      SELECT m.id, m.timestamp, m.sender_email, m.message_type, m.content, m.search_text, m.file_name
      FROM messages m
      INNER JOIN messages_fts fts ON m.rowid = fts.rowid
      WHERE messages_fts MATCH ?
      ORDER BY m.timestamp DESC
      LIMIT ?
    `)

    try {
      stmt.bind([query, limit])
      while (stmt.step()) {
        const row = stmt.get({})
        messages.push({
          id: row.id,
          timestamp: row.timestamp,
          sender_email: row.sender_email,
          message_type: row.message_type,
          content: new Uint8Array(row.content),
          search_text: row.search_text,
          file_name: row.file_name,
        })
      }
    } finally {
      stmt.finalize()
    }

    return messages
  }

  async deleteMessage(id: string): Promise<void> {
    if (!this.initialized || !db) {
      throw new Error('SQLite not initialized')
    }

    const stmt = db.prepare('DELETE FROM messages WHERE id = ?')
    try {
      stmt.bind([id])
      stmt.step()
    } finally {
      stmt.finalize()
    }
  }

  async clearAllMessages(): Promise<void> {
    if (!this.initialized || !db) {
      throw new Error('SQLite not initialized')
    }

    db.exec('DELETE FROM messages')
  }

  close() {
    if (db) {
      db.close()
      db = null
    }
    this.initialized = false
  }
}

export const storage = new SQLiteStorage()
