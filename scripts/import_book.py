"""Create the offline opening dictionary from reviewed Lichess TSV files."""
import csv, json, pathlib, sys
REV = "48a8c0e733facfdc9a3723fe882e51ec28014074"
ROOT = pathlib.Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    path=pathlib.Path(sys.argv[1])
    entries=[]
    for letter in 'abcde':
        with (path / f'{letter}.tsv').open(encoding='utf8') as file:
            for row in csv.DictReader(file,delimiter='\t'):
                if not row['eco'].lower().startswith(letter) or not row['name'] or not row['pgn'].startswith("1. "):
                    raise ValueError("Invalid row")
                entries.append([row['eco'],row['name'],row['pgn']])
    if len(entries)<3000:
        raise ValueError('Incomplete dictionary')
    (ROOT/'web/book.json').write_text(json.dumps(dict(revision=REV,entries=entries),ensure_ascii=False,separators=(',',':'))+'\n')
    print(len(entries),'opening lines')
