#!/usr/bin/env python3
"""Prepare a catalog proposal using HF commit/file identities, never promote it.
Review diff and device runtime compatibility before copying outputs to bundledDeviceRules.
No model bytes or user content are transferred. Only existing curated repository IDs
are requested; popularity/trending is never treated as compatibility evidence.
"""
import argparse
import concurrent.futures
import datetime
import json
from pathlib import Path
import re
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
RUNTIME = 'llama.rn@0.13.0-rc.9'

def metadata(repo):
    url = 'https://huggingface.co/api/models/' + repo + '?blobs=true'
    with urllib.request.urlopen(url, timeout=30) as response:
        data = json.load(response)
    if not re.fullmatch(r'[a-f0-9]{40}', data.get('sha', '')):
        raise ValueError('Missing immutable revision for ' + repo)
    return repo, data

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', required=True, help='Proposal directory (must not be bundledDeviceRules)')
    parser.add_argument('--version', required=True, help='YYYY-MM-DD.revision, reviewed when promoted')
    args = parser.parse_args()
    output = Path(args.output).resolve()
    source = ROOT / 'src/store/bundledDeviceRules'
    if output == source.resolve():
        raise ValueError('Write proposals outside the shipped catalog, then review.')
    if not re.fullmatch(r'\d{4}-\d{2}-\d{2}\.\d{1,6}', args.version):
        raise ValueError('Version must be YYYY-MM-DD.revision')
    documents = [json.loads((source / ('rules.' + platform + '.json')).read_text()) for platform in ('android', 'ios')]
    refs = []
    for doc in documents:
        for tier in doc['tiers'].values():
            for candidate in tier['candidates']:
                refs.append(candidate)
                refs.extend(candidate[key] for key in ('mmproj', 'draft') if key in candidate)
    repos = sorted({ref['hf_repo'] for ref in refs})
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        info = dict(pool.map(metadata, repos))
    for ref in refs:
        data = info[ref['hf_repo']]
        file = next((item for item in data['siblings'] if item['rfilename'] == ref['hf_filename']), None)
        if not file or not re.fullmatch(r'[a-f0-9]{64}', file.get('lfs', {}).get('sha256', '')):
            raise ValueError('Missing expected file SHA-256 for ' + ref['hf_repo'] + '/' + ref['hf_filename'])
        ref['revision'] = data['sha']
        ref['sha256'] = file['lfs']['sha256']
        ref['size_bytes'] = file['lfs']['size']
        if 'model' in ref:
            language = (data.get('cardData') or {}).get('language', [])
            if isinstance(language, str):
                language = [language]
            ref['languages'] = [value for value in language if isinstance(value, str) and len(value) <= 50][:16]
            ref['reviewed_at'] = datetime.datetime.now(datetime.timezone.utc).date().isoformat()
    output.mkdir(parents=True, exist_ok=True)
    for doc in documents:
        doc['rules_version'] = args.version
        doc['schema_version'] = '1.3.0'
        doc['runtime'] = RUNTIME
        (output / ('rules.' + doc['platform'] + '.json')).write_text(json.dumps(doc, indent=2) + '\n')
    print('Prepared proposal for', len(repos), 'curated repositories at', output)

if __name__ == '__main__':
    main()
