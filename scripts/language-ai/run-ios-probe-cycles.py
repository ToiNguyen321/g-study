"""Run only an already-installed, separately approved T28 QA app.

Does not provision, sign, install, access the production app or run energy tests.
Each case uses fresh processes with warm OS file caches. Keep the phone unlocked.
"""
import argparse
import subprocess,json,pathlib,time
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument('--device', required=True)
parser.add_argument('--output', type=pathlib.Path, required=True)
args=parser.parse_args()
root=args.output.resolve()
device=args.device
for case in ['minilm','grammar','nli-int8','nli-q4f16']:
 seen=set()
 for index in range(30):
  dest=root/'cycles'/case/str(index+1)
  dest.mkdir(parents=True,exist_ok=False)
  with (dest/'launch.log').open('w') as log:
   subprocess.run(['xcrun','devicectl','device','process','launch','--device',device,'--terminate-existing','com.danik.gstudy.t28qa','--case',case],stdout=log,stderr=log,check=True)
  # Runs finish in <1 sec in smoke; fetch once after allowing the worker to close files.
  time.sleep(1)
  with (dest/'copy.log').open('w') as log:
   subprocess.run(['xcrun','devicectl','device','copy','from','--device',device,'--domain-type','appDataContainer','--domain-identifier','com.danik.gstudy.t28qa','--source','Documents','--destination',str(dest/'reports')],stdout=log,stderr=log,check=True)
  summary=json.loads((dest/'reports'/f'{case}-summary.json').read_text())
  if summary['status'] != 0 or summary['case'] != case: raise RuntimeError('QA cycle failed')
  raw=(dest/'reports'/f'{case}-summary.json').read_bytes()
  if raw in seen: raise RuntimeError('Stale QA report, no new run evidence')
  seen.add(raw)
  print(json.dumps({'case':case,'cycle':index+1,'status':'PASS'}),flush=True)
