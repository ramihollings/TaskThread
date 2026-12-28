"""Run the same FTS4 statements on desktop SQLite. No Android timing claims."""
from pathlib import Path
import json
import re
import sqlite3
import statistics
import time


def main():
    source = (Path(__file__).resolve().parents[2] /
              'main/java/com/taskthread/app/KnowledgeVaultModule.kt').read_text()

    def sql(prefix):
        query = re.search(r'"(' + re.escape(prefix) + r'[^"]*)"', source)
        assert query, prefix
        return query[1]

    db = sqlite3.connect(':memory:')
    for prefix in ('CREATE TABLE', 'CREATE INDEX', 'CREATE VIRTUAL TABLE'):
        db.execute(sql(prefix))
    insert = sql('INSERT INTO items')
    index = sql('INSERT INTO passages')
    remove = sql('DELETE FROM passages')
    match = sql('SELECT items.ref')
    count = 10_000
    with db:
        for i in range(count):
            body = f'Source {i} #birds study{i} photography'
            if i == 50:
                body = 'Café raven flight'
            doc = db.execute(insert, ('book', f'Note:{i}', json.dumps({'text': body}))).lastrowid
            db.execute(index, (doc, body))
    assert db.execute(match, ('"cafe*"',)).fetchall() == [('Note:50',)]
    assert len(db.execute(match, ('"photo*"',)).fetchall()) == count - 1
    key = ('book', 'Note:50')
    db.execute(remove, key)
    db.execute('DELETE FROM items WHERE section=? AND ref=?', key)
    assert not db.execute(match, ('"raven*"',)).fetchall()
    db.rollback()
    assert db.execute(match, ('"raven*" OR "unrelated*"',)).fetchall() == [('Note:50',)]
    timings = []
    for i in range(100):
        t0 = time.perf_counter()
        assert db.execute(match, (f'"study{9000+i}*"',)).fetchall() == [(f'Note:{9000+i}',)]
        timings.append((time.perf_counter()-t0)*1000)
    print(f'Desktop SQLite, {count} records, 100 selective queries, '
          f'p95 {statistics.quantiles(timings,n=100)[94]:.3f} ms (SQL only)')


if __name__ == '__main__':
    main()
