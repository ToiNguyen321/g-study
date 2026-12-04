import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { audit, newFeature } from './docs.mjs';

const fixtureFiles = [
  'app-docs/BASE.json',
  'app-docs/rules/FEATURE_SPECIFICATION.md',
];

/** Locate the canonical docs from either scripts/ or app-docs/scripts/. */
function findFixtureSource(scriptDirectory) {
  const candidates = [
    path.resolve(scriptDirectory, '..'),
    path.resolve(scriptDirectory, '..', '..'),
  ];
  const source = candidates.find(candidate =>
    fixtureFiles.every(file =>
      fs.statSync(path.join(candidate, file), { throwIfNoEntry: false })?.isFile(),
    ),
  );
  if (!source) {
    throw new Error(`Cannot locate the documentation fixtures from ${scriptDirectory}`);
  }
  return source;
}

const source = findFixtureSource(path.dirname(fileURLToPath(import.meta.url)));

function fixture(t) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'rn-docs-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  fs.mkdirSync(path.join(root, 'app-docs/features'), { recursive: true });
  fs.mkdirSync(path.join(root, 'app-docs/rules'), { recursive: true });
  for (const file of fixtureFiles) {
    fs.copyFileSync(path.join(source, file), path.join(root, file));
  }
  fs.writeFileSync(path.join(root, 'AGENTS.md'), '# Fixture\n');
  fs.writeFileSync(path.join(root, 'app-docs/rules/ENGINEERING.md'), '# Fixture\n');
  fs.writeFileSync(path.join(root, 'app-docs/IMPLEMENTATION_STATUS.md'), '# Fixture\n');
  return root;
}

test('finds canonical fixtures from both script layouts', t => {
  const root = fixture(t);
  assert.equal(findFixtureSource(path.join(root, 'scripts')), root);
  assert.equal(findFixtureSource(path.join(root, 'app-docs/scripts')), root);
  assert.throws(
    () => findFixtureSource(path.join(root, 'app-docs/features/nested/scripts')),
    /Cannot locate the documentation fixtures/,
  );
});

function draft(root,id='T16',ui=true){return newFeature(root,{id,slug:'FILTER',title:'Lọc danh sách',ui});}
function set(root,file,fn){const p=path.join(root,file);fs.writeFileSync(p,fn(fs.readFileSync(p,'utf8')));}
function ready(root,id='T16',ui=true){const f=draft(root,id,ui);set(root,f,s=>s.replace(/\[\[[\s\S]*?\]\]/g,'Mô tả hành vi và kết quả thực tế.'));return f;}
function meta(root,f,fn){set(root,f,s=>s.replace(/(<!-- feature-meta:start -->\s*```json\s*)([\s\S]*?)(\s*```\s*<!-- feature-meta:end -->)/,(_,a,b,c)=>a+JSON.stringify(fn(JSON.parse(b)),null,2)+c));}
function report(root,f){const r=audit(root,{file:f,ready:true});return {ok:r.ok,text:JSON.stringify(r)};}
function reject(root,f,regex){const r=report(root,f);assert.equal(r.ok,false,r.text);assert.match(r.text,regex);}
test('canonical generator: eight headings, draft is not ready',t=>{const r=fixture(t),f=draft(r);assert.equal(audit(r).ok,true);reject(r,f,/placeholder/);});
test('complete UI fixture passes mechanical checks; check does not write',t=>{const r=fixture(t),f=ready(r);const before=fs.readFileSync(path.join(r,f));assert.equal(report(r,f).ok,true);assert.deepEqual(fs.readFileSync(path.join(r,f)),before);});
test('no UI fixture passes',t=>{const r=fixture(t),f=ready(r,'T17',false);assert.equal(report(r,f).ok,true);});
test('duplicate feature and exclusive create rejected',t=>{const r=fixture(t);draft(r);assert.throws(()=>draft(r),/owner/);});
test('unsafe path and title rejected',t=>{const r=fixture(t);assert.throws(()=>newFeature(r,{id:'../T16',slug:'A',title:'A'}));assert.throws(()=>newFeature(r,{id:'T16',slug:'A',title:'a\n# other'}));});
test('missing heading rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace('## 2. Nghiệp vụ','### Nghiệp vụ'));reject(r,f,/eight canonical/);});
test('empty UI actions rejected even if heading exists',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace(/(### Thao tác\n)[\s\S]*?(?=### Trạng thái)/,'$1\n'));reject(r,f,/Thao tác/);});
test('UI component N/A rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace(/(### Component và state\n)[\s\S]*?(?=### Lifecycle)/,'$1N/A: bỏ qua\n'));reject(r,f,/Component và state/);});
test('unverified statement accepted',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s+'\nUNVERIFIED: Chưa có source để đối chiếu tên API.\n');assert.equal(report(r,f).ok,true);});
test('explicit blocker rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s+'\n- BLOCKER: Chưa duyệt hợp đồng.\n');reject(r,f,/Open BLOCKER/);});
test('missing subtask dependency rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace('| none | AC-01','| T16.99 | AC-01'));reject(r,f,/Unknown subtask dependency/);});
test('subtask dependency cycle rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace('| none | AC-01','| T16.01 | AC-01'));reject(r,f,/Subtask cycle/);});
test('unknown AC in plan rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace('| none | AC-01','| none | AC-99'));reject(r,f,/Unknown AC/);});
test('missing acceptance test scenario rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace(/Kiểm thử:.*$/m,''));reject(r,f,/Missing test scenario/);});
test('direct implementation can omit subtask table',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s.replace(/(## 6\. Kế hoạch triển khai\n)[\s\S]*?(?=## 7\.)/,'$1N/A: thực hiện trực tiếp T16.\n\n'));assert.equal(report(r,f).ok,true);});
test('feature dependency missing',t=>{const r=fixture(t),f=ready(r);meta(r,f,m=>({...m,dependsOn:['T99_FILTER.md']}));reject(r,f,/Missing feature dependency/);});
test('feature dependency cycle',t=>{const r=fixture(t),f=ready(r),g=ready(r,'T17');meta(r,f,m=>({...m,dependsOn:[path.basename(g)]}));meta(r,g,m=>({...m,dependsOn:[path.basename(f)]}));reject(r,f,/Feature cycle/);});
test('duplicate task owner including legacy',t=>{const r=fixture(t),f=ready(r);fs.writeFileSync(path.join(r,'app-docs/features/OLD.md'),'<!-- legacy-spec: {"featureId":"OLD","ownerTasks":["T16"]} -->\n# old\n');reject(r,f,/Duplicate task owner/);});
test('legacy editable, no frozen hash or ready claim',t=>{const r=fixture(t),f='app-docs/features/OLD.md';fs.writeFileSync(path.join(r,f),'<!-- legacy-spec: {"featureId":"OLD","ownerTasks":["T01"]} -->\n# old\n');const out=audit(r,{ready:true});assert.equal(out.ok,true);assert.equal(out.results[0].classification,'LEGACY');set(r,f,s=>s+'Changed.\n');assert.equal(audit(r,{ready:true}).ok,true);});
test('unknown unmarked feature rejected',t=>{const r=fixture(t);fs.writeFileSync(path.join(r,'app-docs/features/T99_NEW.md'),'# Missing metadata\n');assert.equal(audit(r).ok,false);});
test('broken local link rejected',t=>{const r=fixture(t),f=ready(r);set(r,f,s=>s+'\n[missing](MISSING.md)\n');reject(r,f,/Missing file/);});
test('symlink feature folder not followed',t=>{const r=fixture(t);fs.symlinkSync(os.tmpdir(),path.join(r,'app-docs/features/unsafe'));assert.throws(()=>draft(r),/symlink/i);});
test('checking single feature allows another draft but checks ownership',t=>{const r=fixture(t),f=ready(r);draft(r,'T17');assert.equal(report(r,f).ok,true);assert.equal(audit(r,{ready:true}).ok,false);});
