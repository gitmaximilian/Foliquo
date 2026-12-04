import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {limitQuestions,automaticAnswer,resolvedAsUnreadable,SIMPLE_QUESTION_LIMIT,simpleRoundClosed,automaticContextAnswers,automaticMissingFieldAnswers} from '../lib/studio.mjs';
import {TranslationQueue} from '../lib/queue.mjs';

const question=(id,kind,extra={})=>({id,kind,question:`Fictional question ${id}`,context:`Fictional context ${id}`,fileIndex:0,page:1,box:null,...extra});

test('Simple mode asks at most three questions and decides the rest without guessing',()=>{
 const questions=[question('n1','name',{suggestion:'Ali Hasan'}),question('n2','name'),question('u1','unreadable'),question('m1',undefined),question('u2','unreadable')];
 const meta={clarifications:[]},kept=limitQuestions(questions,meta,{mode:'simple'});
 assert.equal(SIMPLE_QUESTION_LIMIT,3);
 assert.deepEqual(kept.map(item=>item.id),['u1','m1','u2']);
 assert.deepEqual(meta.clarifications.map(item=>item.questionId),['n1','n2']);
 assert.ok(meta.clarifications.every(item=>item.automatic===true&&item.unreadable===undefined));
 assert.match(meta.clarifications[0].answer,/„Ali Hasan“/);
 assert.match(meta.clarifications[1].answer,/Transliteration/);
});

test('Professional mode keeps every question, and answered questions use up the simple budget',()=>{
 const questions=[question('u1','unreadable'),question('u2','unreadable')];
 const pro={clarifications:[]};assert.equal(limitQuestions(questions,pro,{mode:'pro'}).length,2);assert.equal(pro.clarifications.length,0);
 const later={clarifications:[{questionId:'a'},{questionId:'b'},{questionId:'c'},{questionId:'x',automatic:true}]};
 assert.equal(limitQuestions(questions,later,{mode:'simple'}).length,0);
 assert.ok(questions.every(item=>resolvedAsUnreadable(item,later.clarifications)),'unclear places are marked, not guessed');
});

test('Automatic answers for unclear places request an illegible note',()=>{
 const answer=automaticAnswer(question('u1','unreadable'));
 assert.equal(answer.unreadable,true);assert.equal(answer.automatic,true);assert.match(answer.answer,/Unleserlich-Vermerk/);
});

test('Simple and professional navigation is declared in the page and the mode script is served',async()=>{
 const html=await readFile(new URL('../dist/index.html',import.meta.url),'utf8');
 for(const section of ['style','rules','terms','dossiers'])assert.match(html,new RegExp(`data-section="${section}"`));
 assert.match(html,/id="ui-mode-pro"/);assert.match(html,/ui-mode\.js/);assert.match(html,/my-style\.js/);assert.match(html,/remember-spelling\.js/);assert.match(html,/modern\.css/);assert.match(html,/layout-refresh\.js/);
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 for(const asset of ['ui-mode.js','my-style.js','remember-spelling.js','layout-refresh.js','modern.css'])assert.match(server,new RegExp(`'/${asset.replace('.','\\.')}':'${asset.replace('.','\\.')}'`));
 const css=await readFile(new URL('../dist/modern.css',import.meta.url),'utf8');
 assert.match(css,/html\[data-ui-mode=simple\] \[data-pro-only\]\{display:none!important\}/);
});

test('Simple mode asks no new questions once the person answered a round',()=>{
 const meta={clarifications:[{questionId:'n1',question:'Fictional question n1',context:'Fictional context n1',answer:'Lina Fictive'}]};
 assert.equal(simpleRoundClosed(meta,'simple'),true);assert.equal(simpleRoundClosed(meta,'pro'),false);
 const questions=[question('n1','name'),question('u9','unreadable'),question('m9',undefined)];
 assert.deepEqual(limitQuestions(questions,meta,{mode:'simple'}),[]);
 assert.deepEqual(meta.clarifications.filter(item=>item.automatic).map(item=>item.questionId),['u9','m9'],'only new questions are decided, the answered one keeps the person’s answer');
 assert.equal(meta.clarifications.filter(item=>item.questionId==='n1').length,1);
 const flagged={questionRoundAnswered:true,clarifications:[]};assert.equal(simpleRoundClosed(flagged,'simple'),true);
 assert.equal(limitQuestions([question('u1','unreadable')],flagged,{mode:'simple'}).length,0);
 const fresh={clarifications:[{questionId:'x',automatic:true}]};assert.equal(simpleRoundClosed(fresh,'simple'),false,'automatic decisions alone do not close the first round');
 const pro={questionRoundAnswered:true,clarifications:[]};assert.equal(limitQuestions([question('u1','unreadable')],pro,{mode:'pro'}).length,1);
});

test('Answering a round marks the job, so later steps keep the round closed',async()=>{
 const q=new TranslationQueue(async p=>p.metadata.clarifications?.length?{pdf:'final'}:{requiresInput:true,questions:[{question:'Fictional?',context:'Page 1'}],detected:{}});
 const job=q.add({owner:'o',clientId:'c',requestId:'r',payload:{model:'test',files:[{name:'fictional.pdf',bytes:Buffer.from('%PDF-')}],metadata:{targetLanguage:'Deutsch'}}});
 for(let i=0;i<3;i++)await new Promise(r=>setImmediate(r));assert.equal(job.status,'awaiting_answers');assert.equal(job.payload.metadata.questionRoundAnswered,undefined);
 q.answer(job.id,'o',[{id:job.questions[0].id,answer:'Fictional answer'}]);assert.equal(job.payload.metadata.questionRoundAnswered,true);
});

test('Saved-rule, pattern, glossary and form questions are decided without a second round',()=>{
 const answers=automaticContextAnswers([
  {question:'Which term?',context:'Glossarentscheidung · Fictional term · Erster Vorschlag | Zweiter Vorschlag'},
  {question:'Which pattern term?',context:'Lernregelentscheidung · A · B · Alpha | Beta'},
  {kind:'personal-rule',question:'Which rule?',context:'Foli rule choice · r1'},
  {kind:'learning-layout',question:'Which layout?',context:'Lernlayoutentscheidung · x · 1: A | 2: B'},
  {kind:'personal-rule-scope',scopeField:'documentType',question:'Type?',context:'Foli scope · documentType · b'},
  {kind:'personal-rule-scope',scopeField:'targetLanguage',question:'Target?',context:'Foli scope · targetLanguage · b'}
 ],{documentType:'Geburtsurkunde',targetLanguage:'Englisch'});
 assert.deepEqual(answers.map(item=>item.answer),['Erster Vorschlag','Alpha','1','1','Geburtsurkunde','Englisch']);
 assert.ok(answers.every(item=>item.automatic===true));
 assert.equal(automaticContextAnswers([{kind:'personal-rule-scope',scopeField:'sourceLanguage',question:'Source?',context:'Foli scope · sourceLanguage · b'}]).length,0,'no detected value: the question stays');
 const missing=automaticMissingFieldAnswers([{question:'Field?',context:'Pflichtfeld der Formularvorlage: Fictional',fileIndex:0,page:1,box:null}]);
 assert.equal(missing[0].automatic,true);assert.match(missing[0].answer,/bleibt leer/);
});

test('Every question source in the server passes the Simple round gate',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 assert.ok((server.match(/limitQuestions\(/g)||[]).length>=5,'intake, segment and whole-document questions are limited');
 assert.match(server,/simpleRoundClosed\(payload\.metadata,uiMode\(\)\)&&|simpleRoundClosed\(payload\.metadata,uiMode\(\)\);pass\+\+/);
 assert.match(server,/automaticMissingFieldAnswers\(missing\)/);
 assert.match(server,/addAutomaticDecisions\(followupRequest,before,payload\.metadata\)/);
});

test('Simple mode hides the original-check guidance; it stays available in professional mode',async()=>{
 const read=name=>readFile(new URL(`../dist/${name}`,import.meta.url),'utf8');
 const [guide,html,batch,scan,review]=await Promise.all(['review-guide.js','index.html','batch-preview.js','scan-review.js','review.js'].map(read));
 assert.match(guide,/host\.dataset\.proOnly=''/);assert.match(guide,/cue\.dataset\.proOnly=''/);
 assert.match(html,/<p class="muted" data-pro-only>Automatische Zuordnungen sind Hilfen\. Prüfe jede Angabe am Original/);
 assert.match(html,/<p data-pro-only>Nur bereits am Original bestätigte Felder/);
 assert.match(batch,/hint\.dataset\.proOnly=''/);assert.match(scan,/hint\.dataset\.proOnly=''/);
 assert.match(review,/else if\(!simpleReviewMode\(\)&&window\.TOCRReviewGuide\)/,'Simple mode downloads without the dialog');
 assert.match(guide,/ackOptional/);
});
