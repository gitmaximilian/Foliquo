import {test,expect} from '@playwright/test';
import {mkdtemp,rm} from 'node:fs/promises';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {PDFDocument,StandardFonts} from 'pdf-lib';
import {Workspace} from '../../lib/workspace.mjs';
import {createApp} from '../../server.mjs';

// Fictional Arabic certificate with swapped languages (German → Arabic chosen). The answer switches the target to German.
test('swapped languages are offered as a swap and the answer changes the target language',async({page})=>{
 test.setTimeout(60000);
 const dir=await mkdtemp(join(tmpdir(),'foliquo-language-direction-')),workspace=await new Workspace(dir).init();
 Object.assign(workspace.data.settings,{uiMode:'simple',locale:'de',introComplete:true});await workspace.save();
 const fields=[{label:'Name',kind:'name',source:'Sami Beispiel',translated:'Sami Beispiel',fileIndex:0,page:1,box:null}],targets=[];
 const provider={selected:'openai',status:()=>({connected:true,planEnabled:true}),summaries:()=>[{id:'openai',configured:true,label:'OpenAI API'}],models:async()=>[{id:'fictional-model'}],respond:async request=>{
  if(request.instructions.includes('Extrahiere alle sichtbaren'))return JSON.stringify({documentType:'Geburtsurkunde',sourceLanguage:'Arabisch',fields,uncertainRegions:[]});
  targets.push(request.instructions.match(/Die Zielsprache ist ([^.]+)\./)?.[1]);
  return JSON.stringify({status:'ready',sourceLanguage:'Arabisch',documentType:'Geburtsurkunde',text:'Fiktive Geburtsurkunde\nName: Sami Beispiel',questions:[],fields,regions:[]});
 }};
 const probe=createServer();await new Promise(resolve=>probe.listen(0,'127.0.0.1',resolve));const port=probe.address().port;await new Promise(resolve=>probe.close(resolve));
 const app=createApp({workspace,port,connection:{data:{}},provider});await new Promise(resolve=>app.listen(port,'127.0.0.1',resolve));
 try{
  await page.goto(`http://127.0.0.1:${port}`);
  await page.evaluate(()=>{for(const [id,value]of [['source-language','Deutsch'],['target-language','Arabisch']]){const select=document.getElementById(id);select.value=value;select.dispatchEvent(new Event('change',{bubbles:true}));}});
  const pdf=await PDFDocument.create(),font=await pdf.embedFont(StandardFonts.Helvetica);pdf.addPage().drawText('Fictional certificate for a local browser check.',{x:50,y:730,font,size:12});
  await page.locator('#file').setInputFiles({name:'fictional-certificate.pdf',mimeType:'application/pdf',buffer:Buffer.from(await pdf.save())});
  await expect(page.locator('#translate')).toBeEnabled();await page.locator('#translate').click();
  await page.getByRole('button',{name:'Rückfragen beantworten'}).click();
  const field=page.locator('.clarification-field').first();
  await expect(field).toContainText('Sind die Sprachen vertauscht?',{timeout:25000});
  await expect(field.locator('.question-unreadable')).toHaveCount(0);
  await field.locator('.question-use').click();
  await expect(page.locator('#featured-job-actions [data-queue-action=review]')).toBeVisible({timeout:25000});
  expect(targets).toEqual(['Deutsch']);
  const jobs=await page.evaluate(()=>fetch('/api/jobs').then(r=>r.json()));
  expect(jobs.jobs[0].targetLanguage).toBe('Deutsch');
 }finally{await new Promise(resolve=>{app.close(resolve);app.closeAllConnections();});await workspace.tail;await rm(dir,{recursive:true,force:true});}
});
