import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Readable} from 'node:stream';
import {createApp} from '../server.mjs';
import {downloadName,createDesktopDownloads} from '../lib/desktop-downloads.mjs';

test('Desktop download names keep the real name and drop path and control characters',()=>{
 assert.equal(downloadName('Geburtsurkunde_Max-Mustermann.zip'),'Geburtsurkunde_Max-Mustermann.zip');
 assert.equal(downloadName(encodeURIComponent('Führerschein_Jörg-Weiß.pdf')),'Führerschein_Jörg-Weiß.pdf');
 assert.equal(downloadName(encodeURIComponent('شهادة-ميلاد_عمر.pdf')),'شهادة-ميلاد_عمر.pdf');
 assert.equal(downloadName('..%2F..%5Cevil.pdf'),'evil.pdf');
 assert.equal(downloadName('Evil‮gpj.exe'),'Evilgpj.exe');
 assert.equal(downloadName(''),'foliquo-download');
 assert.equal(downloadName('%E0%A4%A'),'%E0%A4%A','an invalid escape stays literal');
});

test('A staged desktop download is served once, to its own session, and expires',async t=>{
 const root=await mkdtemp(join(tmpdir(),'foliquo-stage-test-'));t.after(()=>rm(root,{recursive:true,force:true}));
 let clock=1000;const downloads=createDesktopDownloads({directory:root,lifetime:500,now:()=>clock});
 const request=(body,headers)=>Object.assign(Readable.from([Buffer.from(body)]),{headers});
 const staged=await downloads.stage(request('PDF',{'x-foliquo-filename':encodeURIComponent('Reisepass_Nora-Fiktiv.pdf'),'content-type':'application/pdf'}),{session:'a'});
 assert.match(staged.url,/^\/api\/desktop-download\/[a-f0-9]{48}\/Reisepass_Nora-Fiktiv\.pdf$/);
 const token=staged.url.split('/')[3];
 assert.equal(downloads.take(token,'b'),null,'another session cannot take it');
 const entry=downloads.take(token,'a');assert.equal(entry.name,'Reisepass_Nora-Fiktiv.pdf');assert.equal(entry.type,'application/pdf');assert.equal(await readFile(entry.path,'utf8'),'PDF');
 assert.equal(downloads.take(token,'a'),null,'one download only');
 await downloads.stage(request('x',{'x-foliquo-filename':'a.txt','content-type':'text/html; charset=utf-8'}),{session:'a'});assert.equal(downloads.size,1);
 clock+=600;assert.equal(downloads.size,0,'expired entries are removed');
 const small=createDesktopDownloads({directory:root,limit:2});
 await assert.rejects(small.stage(request('abc',{'x-foliquo-filename':'big.bin'}),{session:'a'}),/zu groß/);
 await downloads.close();await small.close();
 assert.deepEqual(await readdir(root),[],'temporary files are deleted on close');
});

test('The local service stages a desktop download and serves it with its real name',async t=>{
 const port=15611,origin=`http://127.0.0.1:${port}`;
 const connection={data:{hostId:'urn:uuid:desktop-download'},status:()=>({connected:false})};
 const app=createApp({connection,port});
 await new Promise((resolve,reject)=>app.once('error',reject).listen(port,'127.0.0.1',resolve));
 t.after(()=>new Promise(resolve=>app.close(resolve)));
 const home=await fetch(origin),cookie=home.headers.get('set-cookie').split(';')[0];
 const {csrf}=await fetch(origin+'/api/session',{headers:{cookie}}).then(r=>r.json());
 const name='Geburtsurkunde_Max-Mustermann.zip',bytes=new Uint8Array([80,75,3,4,1,2,3]);
 assert.equal((await fetch(origin+'/api/desktop-download',{method:'POST',headers:{cookie,origin,'x-foliquo-filename':encodeURIComponent(name),'content-type':'application/zip'},body:bytes})).status,403,'staging needs the session guard');
 const staged=await fetch(origin+'/api/desktop-download',{method:'POST',headers:{cookie,origin,'x-foliquo-csrf':csrf,'x-foliquo-filename':encodeURIComponent(name),'content-type':'application/zip'},body:bytes}).then(r=>r.json());
 assert.equal(staged.name,name);
 assert.equal((await fetch(origin+staged.url)).status,401,'a request without the session cookie gets nothing');
 const response=await fetch(origin+staged.url,{headers:{cookie}});
 assert.equal(response.status,200);
 assert.equal(response.headers.get('content-type'),'application/zip');
 assert.equal(response.headers.get('content-disposition'),`attachment; filename="${name}"; filename*=UTF-8''${name}`);
 assert.equal(response.headers.get('cache-control'),'no-store');
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),bytes);
 assert.equal((await fetch(origin+staged.url,{headers:{cookie}})).status,404,'the URL works once');
});

test('Desktop pages download through the staged URL and the desktop app offers its name',async()=>{
 const connection=await readFile(new URL('../dist/connection.js',import.meta.url),'utf8');
 assert.match(connection,/window\.__FOLIQUO_DESKTOP__===true\)\{try\{const response=await fetch\('\/api\/desktop-download'/);
 assert.match(connection,/'X-Foliquo-Filename':encodeURIComponent\(name\)/);
 const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8');assert.match(app,/void downloadBlob\(new Blob\(\[text\]/);
 const rules=await readFile(new URL('../dist/personal-rules.js',import.meta.url),'utf8');assert.match(rules,/void downloadBlob\(blob,fileName\)/);
 const main=await readFile(new URL('../desktop/src-tauri/src/main.rs',import.meta.url),'utf8');
 assert.match(main,/mod download_name;/);
 assert.match(main,/download_name::default_name\(local\.then\(\|\| url\.path\(\)\)/);
 assert.doesNotMatch(main,/unwrap_or\("foliquo-download"\)/,'the WebView placeholder name is never offered directly');
});
