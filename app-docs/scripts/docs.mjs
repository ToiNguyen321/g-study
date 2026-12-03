#!/usr/bin/env node
/** Lightweight documentation checks. Read-only check; new exclusively creates one draft. */
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const DIR='app-docs/features', RULE='app-docs/rules/FEATURE_SPECIFICATION.md';
const ID=/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;
const TASK=/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/;
const META=/<!-- feature-meta:start -->\s*```json\s*([\s\S]*?)```\s*<!-- feature-meta:end -->/;
const LEGACY=/^<!-- legacy-spec: (.+) -->/;
const REF=/^<!-- reference-only -->/;
function safe(root,rel,exists=true){
 if(typeof rel!=='string'||!rel||path.isAbsolute(rel)) throw Error('Invalid relative path: '+rel);
 const full=path.resolve(root,rel), r=path.relative(root,full);
 if(r==='..'||r.startsWith('..'+path.sep)||path.isAbsolute(r)) throw Error('Path escapes repo: '+rel);
 let cur=root;
 for(const part of r.split(path.sep).filter(Boolean)){cur=path.join(cur,part);try{if(fs.lstatSync(cur).isSymbolicLink())throw Error('Symlink not allowed: '+rel);}catch(e){if(e.code!=='ENOENT')throw e;}}
 if(exists&&!fs.existsSync(full))throw Error('Missing file: '+rel);
 return full;
}
function read(root,rel){const f=safe(root,rel);const s=fs.statSync(f);if(!s.isFile()||s.size>2*1024*1024)throw Error('Invalid document: '+rel);return fs.readFileSync(f,'utf8');}
function walk(root,dir){const f=safe(root,dir,false);if(!fs.existsSync(f))return [];return fs.readdirSync(f,{withFileTypes:true}).flatMap(e=>{if(e.isSymbolicLink())throw Error('Unexpected symlink: '+e.name);const n=dir+'/'+e.name;return e.isDirectory()?walk(root,n):e.name.endsWith('.md')?[n]:[];});}
function unfenced(text){let fence=null;return text.split(/\r?\n/).map(line=>{const m=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);if(m){if(!fence){fence=m[1];return '';}if(m[1][0]===fence[0]&&m[1].length>=fence.length&&!m[2].trim()){fence=null;return '';}}return fence?'':line;}).join('\n');}
function sections(text,level=2){const raw=unfenced(text);const matches=[...raw.matchAll(new RegExp('^'+'#'.repeat(level)+' (.+)$','gm'))];return matches.map((m,i)=>({heading:m[1].trim(),body:raw.slice(m.index+m[0].length,matches[i+1]?.index??raw.length).trim()}));}
function config(root){const c=JSON.parse(read(root,'app-docs/BASE.json'));if(c.featureSpecVersion!==3)throw Error('Unsupported spec version');const s=read(root,RULE), m=s.match(/<!-- feature-template:start -->\s*([\s\S]*?)\s*<!-- feature-template:end -->/);if(!m||sections(m[1]).length!==8)throw Error('Invalid canonical template');return {c,template:m[1]+'\n',headings:sections(m[1]).map(x=>x.heading)};}
function entry(root,file){const text=read(root,file);if(REF.test(text))return {file,text,kind:'REFERENCE'};const legacy=text.match(LEGACY);const meta=text.match(META);if(legacy&&meta)throw Error('Mixed legacy and current metadata');if(!legacy&&!meta)throw Error('Missing feature metadata or explicit reference marker');return {file,text,kind:legacy?'LEGACY':'CURRENT',meta:JSON.parse((legacy??meta)[1])};}
function uniqueStrings(v,re){return Array.isArray(v)&&v.every(x=>typeof x==='string'&&re.test(x))&&new Set(v).size===v.length;}
function graphCheck(graph,errors,label){const visiting=new Set(),done=new Set();function visit(n){if(visiting.has(n)){errors.push(`${label} cycle: ${n}`);return;}if(done.has(n))return;visiting.add(n);for(const d of graph.get(n)??[])if(graph.has(d))visit(d);visiting.delete(n);done.add(n);}for(const n of graph.keys())visit(n);}
function validateCurrent(e,ctx,ready){const errors=[], m=e.meta, sec=sections(e.text);const fail=x=>errors.push(x);
 if(m.format!==3||typeof m.ui!=='boolean'||typeof m.specVersion!=='string'||!/^\d+\.\d+\.\d+$/.test(m.specVersion))fail('Invalid format/ui/specVersion');
 if(!uniqueStrings(m.dependsOn,/^[A-Z0-9_]+\.md$/))fail('Invalid dependsOn');
 if(JSON.stringify(sec.map(s=>s.heading))!==JSON.stringify(ctx.headings))fail('Expected eight canonical headings in order');
 if(!ready||sec.length!==8)return errors;
 if(/\[\[[\s\S]*?\]\]|__[A-Z_]+__/.test(e.text))fail('Unfilled template placeholder');
 if(/^\s*(?:[-*]\s+)?BLOCKER\s*:/mi.test(unfenced(e.text)))fail('Open BLOCKER; resolve before ready');
 const na=s=>/^N\/A:\s*\S+/i.test(s);
 const substantive=s=>s.trim()&&!/^N\/A\s*:?\s*$/i.test(s.trim());
 for(const [i,s] of sec.entries())if(!substantive(s.body))fail(`Empty section ${i+1}`);
 for(const i of [0,1,4,6,7])if(na(sec[i].body))fail(`Section ${i+1} needs substantive content`);
 // Mechanical minimum: named subsections must contain prose/table content, not just headings or N/A.
 function requiredParts(body,names,allowNA=false){const parts=sections(body,3);for(const n of names){const part=parts.find(p=>p.heading===n);if(!part||!substantive(part.body)||(!allowNA&&na(part.body)))fail(`Missing substantive ${n}`);}}
 if(m.ui)requiredParts(sec[2].body,['Bố cục','Thao tác','Trạng thái']);else if(!na(sec[2].body))fail('No-UI spec: section 3 must explain N/A');
 requiredParts(sec[4].body,['Component và state','Lifecycle và chất lượng'],!m.ui);
 const acs=[...sec[6].body.matchAll(/^\s*(?:[-*]\s+|###\s+)?(AC-\d{2,})\s*(?:—|-|:|\|)\s*(\S.*)$/gm)];
 for(const [i,a] of acs.entries()){const body=sec[6].body.slice(a.index,acs[i+1]?.index??sec[6].body.length);if(!/Kiểm thử:\s*\S/i.test(body))fail(`Missing test scenario for ${a[1]}`);}
 const acIds=acs.map(a=>a[1]);if(!acIds.length)fail('Missing acceptance criteria (AC-01 ...)');if(new Set(acIds).size!==acIds.length)fail('Duplicate AC ID');
 // Split work uses one simple table; dependencies are within this file, cross-feature in metadata.
 const plan=sec[5].body;
 if(na(plan)&&!m.ownerTasks?.some(t=>new RegExp(`\\b${t}\\b`).test(plan)))fail('Direct implementation must identify its owner task');
 if(!na(plan)){
 const rows=plan.split('\n').filter(l=>/^\s*\|/.test(l)).map(l=>l.trim().slice(1,-1).split(/(?<!\\)\|/).map(x=>x.trim())).filter(r=>!r.every(x=>/^:?-+:?$/.test(x)));
 if(JSON.stringify(rows.shift())!==JSON.stringify(['Task','Nội dung','Dependency','AC']))fail('Invalid subtask table header');
 if(!rows.length)fail('Missing subtask rows');
 const tasks=new Map(),covered=new Set();
 for(const r of rows){if(r.length!==4){fail('Malformed subtask row');continue;}const [id,desc,deps,ac]=r;const parent=id.split('.')[0];if(!/^[A-Z][A-Z0-9_]*\.\d{2,}$/.test(id)||!m.ownerTasks?.includes(parent)||!desc)fail(`Invalid subtask ${id}`);if(tasks.has(id))fail(`Duplicate subtask ${id}`);const ds=deps==='none'?[]:deps.split(',').map(x=>x.trim());tasks.set(id,ds);const ids=ac.split(',').map(x=>x.trim());for(const a of ids){if(!acIds.includes(a))fail(`Unknown AC ${a} in ${id}`);covered.add(a);}}
 for(const [id,ds] of tasks)for(const d of ds)if(!tasks.has(d))fail(`Unknown subtask dependency ${d} in ${id}`);
 graphCheck(tasks,errors,'Subtask');for(const ac of acIds)if(!covered.has(ac))fail(`Unassigned acceptance ${ac}`);
 }
 return errors;
}
export function audit(root,{file,ready=false}={}){root=fs.realpathSync(root);const ctx=config(root),errors=[],results=[],entries=[];const files=walk(root,DIR);
 if(file){safe(root,file);if(!files.includes(file))throw Error('Select a feature Markdown path relative to root');}
 for(const f of files){try{entries.push(entry(root,f));}catch(e){errors.push(`${f}: ${e.message}`);}}
 const featureIds=new Map(),owners=new Map(),graph=new Map(),known=new Set(entries.filter(e=>e.kind!=='REFERENCE').map(e=>e.file));
 for(const e of entries){const m=e.meta,local=[];if(e.kind!=='REFERENCE'){
 if(!m||typeof m.featureId!=='string'||!ID.test(m.featureId)||!uniqueStrings(m.ownerTasks,TASK))local.push('Invalid featureId/ownerTasks');
 else {if(featureIds.has(m.featureId))local.push(`Duplicate feature ID ${m.featureId}`);featureIds.set(m.featureId,e.file);for(const task of m.ownerTasks){if(owners.has(task))local.push(`Duplicate task owner ${task}: ${owners.get(task)}`);owners.set(task,e.file);}}
 if(e.kind==='CURRENT'){
 if(!path.basename(e.file).startsWith(`${m?.featureId}_`)||!/^([A-Z][A-Z0-9_]+)\.md$/.test(path.basename(e.file)))local.push('Invalid feature filename');
 try{local.push(...validateCurrent(e,ctx,ready&&(!file||file===e.file)));}catch(ex){local.push(ex.message);}
 const deps=Array.isArray(m?.dependsOn)?m.dependsOn:[];const ds=[];for(const d of deps){if(typeof d!=='string'||!/^[A-Z0-9_]+\.md$/.test(d)){local.push('Invalid dependency path');continue;}const target=path.posix.join(path.posix.dirname(e.file),d);if(!known.has(target))local.push(`Missing feature dependency ${d}`);ds.push(target);}graph.set(e.file,ds);
 }
 }
 results.push({file:e.file,classification:e.kind==='CURRENT'?(ready&&(!file||file===e.file)?'STRUCTURE_READY':'DRAFT_STRUCTURE'):e.kind,errors:local});}
 graphCheck(graph,errors,'Feature');
 for(const f of ['AGENTS.md',...walk(root,'app-docs')])for(const match of unfenced(read(root,f)).matchAll(/\]\(([^)]+)\)/g)){const raw=match[1].trim().replace(/^<|>$/g,'').split(/\s+"/)[0];if(/^(?:[a-z][a-z0-9+.-]*:|#)/i.test(raw))continue;try{const t=decodeURIComponent(raw.split('#')[0]);if(t)safe(root,path.relative(root,path.resolve(root,path.dirname(f),t)));}catch(e){errors.push(`Link in ${f}: ${e.message}`);}}
 return {ok:!errors.length&&results.every(r=>!r.errors.length),results,errors,notice:'Mechanical documentation checks only; legacy/reference files are not format-3 ready. No business approval or app tests.'};
}
export function newFeature(root,{id,slug,title,ui=true}){root=fs.realpathSync(root);const ctx=config(root);if(!ID.test(id??'')||!ID.test(slug??'')||typeof title!=='string'||!title.trim()||/[\r\n<>]|__|\[\[/.test(title))throw Error('Invalid id, slug or title');if(typeof ui!=='boolean')throw Error('Invalid ui');
 for(const f of walk(root,DIR)){const e=entry(root,f);if(e.meta?.featureId===id||e.meta?.ownerTasks?.includes(id)||path.basename(f).startsWith(id+'_'))throw Error('Feature/task already has an owner: '+id);}
 const rel=`${DIR}/${id}_${slug}.md`;const meta={format:3,featureId:id,specVersion:'0.1.0',ownerTasks:[id],dependsOn:[],ui};let text=ctx.template.replaceAll('__FEATURE_ID__',id).replaceAll('__TITLE__',()=>title.trim()).replace('__METADATA_JSON__',JSON.stringify(meta,null,2));if(!ui)text=text.replace(/^## 3\.[\s\S]*?(?=^## 4\.)/m,'## 3. UI/UX\nN/A: Tính năng không thay đổi UI.\n\n');fs.writeFileSync(safe(root,rel,false),text,{flag:'wx',encoding:'utf8'});return rel;
}
function main(){const [command,...args]=process.argv.slice(2), opts={};const switches=new Set(['ready','all','json','no-ui']);for(let i=0;i<args.length;i++){const k=args[i];if(!k.startsWith('--')||Object.hasOwn(opts,k))throw Error('Invalid option '+k);opts[k]=switches.has(k.slice(2))?true:args[++i];if(opts[k]===undefined||String(opts[k]).startsWith('--'))throw Error('Missing option value '+k);}
 const allow=command==='new'?['--root','--id','--slug','--title','--no-ui']:['--root','--file','--all','--ready','--json'];for(const k of Object.keys(opts))if(!allow.includes(k))throw Error('Unknown option '+k);const root=opts['--root']??process.cwd();if(command==='new'){console.log('Created draft: '+newFeature(root,{id:opts['--id'],slug:opts['--slug'],title:opts['--title'],ui:!opts['--no-ui']}));}else if(command==='check'){if(opts['--all']&&opts['--file'])throw Error('Choose --all or --file');const r=audit(root,{file:opts['--file'],ready:!!opts['--ready']});if(opts['--json'])console.log(JSON.stringify(r,null,2));else{for(const x of r.results){console.log(x.classification+' '+x.file);for(const e of x.errors)console.log(' ERROR: '+e);}for(const e of r.errors)console.log('ERROR: '+e);console.log((r.ok?'PASS':'FAIL')+' — '+r.notice);}if(!r.ok)process.exitCode=1;}else throw Error('Use new --id T16 --slug NAME --title TITLE [--no-ui] or check [--all|--file PATH] [--ready]');}
if(process.argv[1]&&import.meta.url===pathToFileURL(path.resolve(process.argv[1])).href){try{main();}catch(e){console.error('ERROR: '+e.message);process.exitCode=1;}}
