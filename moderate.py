"""Review and remove public content from the server's local database.

This command is intended for an operator with filesystem access to the data
directory. It does not expose a network administration endpoint.
"""
import argparse
import json
import os
import sqlite3
import sys
import unicodedata
from pathlib import Path

from margin import Margin
from public_library import PublicLibrary


def main(argv=None):
    default_dir = Path(os.environ.get('LINGTYPE_DATA_DIR', Path(__file__).resolve().parent / '.lingtype'))
    parser = argparse.ArgumentParser(description='檢視或移除公開教材、留言、頁邊的理解、小屋與角色（僅限本機管理者）。')
    parser.add_argument('--data-dir', type=Path, default=default_dir, help='伺服器資料目錄，預設與 LINGTYPE_DATA_DIR 相同')
    parser.add_argument('action', choices=('show-book', 'show-comment', 'list-comments', 'remove-book', 'remove-comment', 'show-home', 'remove-home', 'show-character', 'remove-character', 'show-note', 'remove-note', 'list-reports'))
    parser.add_argument('id', nargs='?', default='', help='完整的 32 字元公開教材、留言或理解 ID，8 字元小屋代碼，或 16 字元角色 ID')
    args = parser.parse_args(argv)
    if not args.id and args.action != 'list-reports': parser.error('需要 ID')
    path = args.data_dir / 'public.db'
    if not path.is_file():
        print(f'找不到資料庫：{path}', file=sys.stderr)
        return 1
    try:
        library = PublicLibrary(path)
        show, remove, warning = {
            'book': (library.moderation_book, library.moderation_remove_book, '移除文章會同時刪除封面、留言、按讚、頁邊記號、閱讀及練習紀錄。'),
            'comment': (library.moderation_comment, library.moderation_remove_comment, '即將移除這則留言，以及它的回覆和表情回應。'),
            'comments': (library.moderation_comments, None, ''),
            'reports': (library.moderation_reports, None, ''),
            'character': (library.character, library.moderation_remove_character, '即將移除這個角色，它不會再出現。'),
            'note': (Margin(library).note, Margin(library).moderation_remove, '即將移除這則頁邊的理解。'),
            'home': (library.home, library.moderation_remove_home, '即將移除這間小屋，屋主的藏書不受影響。'),
        }[args.action.split('-')[1]]
        record = show(args.id) if args.id else show()
        if record is None:
            print('找不到指定資料。', file=sys.stderr)
            return 1
        # Preserve readable multilingual text while escaping terminal controls
        # and direction-changing format characters from untrusted content.
        rendered = json.dumps(record, ensure_ascii=False, indent=2)
        print(''.join(char.encode('unicode_escape').decode('ascii') if char != '\n' and unicodedata.category(char) in ('Cc', 'Cf', 'Zl', 'Zp') else char for char in rendered))
        if not args.action.startswith('remove-'): return 0
        print(warning)
        try:
            confirmed = input('輸入上方完整 ID 確認移除：').strip()
        except EOFError:
            confirmed = ''
        if confirmed != args.id:
            print('未確認，沒有移除。', file=sys.stderr)
            return 1
        if not remove(record):
            print('資料已改變或不存在，請重新檢視。', file=sys.stderr)
            return 1
        print('已移除。')
        return 0
    except (ValueError, OSError, sqlite3.Error) as error:
        print(f'無法完成操作：{error}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
