from pathlib import Path
import unittest
import sqlite3
import re
import json
import xml.etree.ElementTree as ET
ROOT = Path(__file__).resolve().parents[3]
class DownloadSecurityTests(unittest.TestCase):
    def test_legacy_migration_rejects_private_tokens_and_preserves_public_and_completed_rows(self):
        source = (ROOT/'src/main/java/com/taskthread/app/download/DownloadDatabase.kt').read_text()
        migration = source.split('private val MIGRATION_2_3', 1)[1].split('@Volatile', 1)[0]
        statements = re.findall(r'database.execSQL\((.*?)\)', migration, re.S)
        # Execute the actual migration SQL, including its Kotlin string concatenation.
        sql = []
        for statement in statements:
            if statement.strip().startswith('"'):
                # UPDATE contains SQL parentheses, so read its full expression separately.
                if 'UPDATE downloads' in statement:
                    statement = migration.split('database.execSQL(', 1)[1].split('\n            }', 1)[0].rstrip().removesuffix(')')
                sql.append(''.join(json.loads(part) for part in re.findall(r'"(?:[^"\\]|\\.)*"', statement)))
        db = sqlite3.connect(':memory:')
        db.execute('CREATE TABLE downloads (authToken TEXT, status TEXT, error TEXT)')
        db.executemany('INSERT INTO downloads VALUES (?, ?, NULL)', [('legacy-secret', 'PAUSED'), (None, 'QUEUED'), ('old-secret', 'COMPLETED')])
        for statement in sql: db.execute(statement)
        rows = db.execute('SELECT * FROM downloads').fetchall()
        self.assertEqual(rows[0][0:2], ('ttcred:reauthorization-required', 'FAILED'))
        self.assertIn('Reauthorize', rows[0][2])
        self.assertEqual(rows[1], (None, 'QUEUED', None))
        self.assertEqual(rows[2][0:2], ('ttcred:reauthorization-required', 'COMPLETED'))
    def test_download_database_excluded_without_excluding_chat_database(self):
        for filename in ['backup_rules_legacy.xml', 'backup_rules_12_plus.xml']:
            root = ET.parse(ROOT/'src/main/res/xml'/filename).getroot()
            sections = list(root) if root.tag == 'data-extraction-rules' else [root]
            for section in sections:
                exclusions = {(e.get('domain'), e.get('path')) for e in section.findall('exclude')}
                for path in ['downloads.db', 'downloads.db-wal', 'downloads.db-shm', 'downloads.db-journal']:
                    self.assertIn(('database', path), exclusions)
                for db in ['RKStorage', 'AsyncStorage']:
                    for suffix in ['', '-wal', '-shm', '-journal']:
                        self.assertIn(('database', db + suffix), exclusions)
                self.assertIn(('file', 'sync-v1/'), exclusions)
                self.assertNotIn(('database', 'taskthread.db'), exclusions)
                self.assertNotIn(('database', '.'), exclusions)
if __name__ == '__main__': unittest.main()
