import {test,expect} from '@playwright/test';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {Workspace} from '../../lib/workspace.mjs';
import {createApp} from '../../server.mjs';

// Fictional birth certificate: Simple mode downloads at once and names the file Dokumentart_Name.
async function simpleExport(page,{desktop=false,olderEngine=false}={}){
 if(desktop)await page.addInitScript(()=>{window.__FOLIQUO_DESKTOP__=true;});
 // Engines before 2026 (older Safari/WKWebView on macOS, older Chromium) lack these; the PDF preview must still render.
 if(olderEngine)await page.addInitScript(()=>{for(const type of [Map,WeakMap])for(const name of ['getOrInsertComputed','getOrInsert'])delete type.prototype[name];delete Math.sumPrecise;delete Uint8Array.fromBase64;delete Uint8Array.prototype.toHex;delete Promise.try;});
 const dir=await mkdtemp(join(tmpdir(),'foliquo-simple-export-')),workspace=await new Workspace(dir).init();
 Object.assign(workspace.data.settings,{uiMode:'simple',locale:'de',introComplete:true});await workspace.save();
 const fields=[{label:'Name des Kindes',kind:'name',source:'Max Mustermann',translated:'Max Mustermann',fileIndex:0,page:1,box:null},{label:'Name des Vaters',kind:'name',source:'Karl Mustermann',translated:'Karl Mustermann',fileIndex:0,page:1,box:null}];
 const provider={selected:'openai',status:()=>({connected:true,planEnabled:true}),summaries:()=>[{id:'openai',configured:true,label:'OpenAI API'}],models:async()=>[{id:'fictional-model'}],respond:async request=>{
  if(request.instructions.includes('Extrahiere alle sichtbaren'))return JSON.stringify({documentType:'Geburtsurkunde',fields,uncertainRegions:[]});
  return JSON.stringify({status:'ready',sourceLanguage:'Englisch',documentType:'Geburtsurkunde',text:'Fiktive Geburtsurkunde\nName des Kindes: Max Mustermann',questions:[],fields,regions:[]});
 }};
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const app=createApp({workspace,port,connection:{data:{}},provider});await new Promise(resolve=>app.listen(port,'127.0.0.1',resolve));
 try{
  await page.goto(`http://127.0.0.1:${port}`);
  await expect(page.locator('html')).toHaveAttribute('data-ui-mode','simple');
  const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);pdf.addPage().drawText('Fictional birth certificate for a local browser check.',{x:50,y:730,font,size:12});
  await page.locator('#file').setInputFiles({name:'fictional-birth.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
  await expect(page.locator('#translate')).toBeEnabled();await page.locator('#translate').click();
  const review='#featured-job-actions [data-queue-action=review]';await expect(page.locator(review)).toBeVisible({timeout:25000});await page.locator(review).click();
  await expect(page.locator('#review-final-both')).toBeEnabled();
  await expect(page.locator('#review-page-label')).toHaveText(/^Seite 1 von \d+$/);await expect(page.locator('#review-page-canvas canvas')).toHaveCount(1);await expect(page.locator('#review-preview-error')).toHaveText('');
  await expect(page.locator('#review-final-status')).toHaveText('Deine Übersetzung ist fertig. Du kannst sie jetzt herunterladen.');
  await expect(page.locator('#review-guide')).toBeHidden();
  const download=page.waitForEvent('download');await page.locator('#review-final-both').click();
  const file=await download;await expect(page.locator('#review-final-summary')).toHaveCount(0);
  expect(file.suggestedFilename()).toBe('Geburtsurkunde_Max-Mustermann.zip');
  if(desktop)expect(new URL(file.url()).pathname).toMatch(/^\/api\/desktop-download\/[a-f0-9]{48}\/Geburtsurkunde_Max-Mustermann\.zip$/);
  else expect(file.url()).toMatch(/^blob:/);
  const {unzipSync}=await import('fflate');expect(Object.keys(unzipSync(await readFile(await file.path())))).toEqual(['Geburtsurkunde_Max-Mustermann.pdf','Geburtsurkunde_Max-Mustermann.docx']);
  await expect(page.locator('#review-final-status')).toHaveText('Diese Version wurde heruntergeladen und ist bereit zum Export.');
 }finally{await new Promise(resolve=>{app.close(resolve);app.closeAllConnections();});await workspace.tail;await rm(dir,{recursive:true,force:true});}
}

test('simple mode downloads without the original-check dialog and names the file by type and person',async({page})=>{
 test.setTimeout(60000);await simpleExport(page);
});

// WebView2 names blob downloads `<guid>.tmp`; the desktop window downloads from a one-time URL that carries the real name.
test('the desktop window downloads through a one-time URL with the real file name',async({page})=>{
 test.setTimeout(60000);await simpleExport(page,{desktop:true});
});

// User feedback: the translation PDF stayed empty in the review step on older engines.
test('the review shows the translation PDF on engines without the newest JavaScript features',async({page})=>{
 test.setTimeout(60000);await simpleExport(page,{olderEngine:true});
});
