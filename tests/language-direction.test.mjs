import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {languageDirectionQuestion,decideLanguageDirection,applyLanguageDirection,mentionedLanguages,languageName} from '../lib/language-direction.mjs';
import {TranslationQueue} from '../lib/queue.mjs';
import {simpleRoundClosed} from '../lib/studio.mjs';

test('Swapped languages are detected when the document is already in the target language',()=>{
 const question=languageDirectionQuestion({sourceLanguage:'Deutsch',targetLanguage:'Arabisch'},'Arabisch');
 assert.equal(question.kind,'language-direction');
 assert.equal(question.detectedLanguage,'Arabisch');assert.equal(question.targetLanguage,'Arabisch');assert.equal(question.proposedLanguage,'Deutsch');
 assert.equal(question.suggestion,'Deutsch');
 assert.match(question.question,/Sind die Sprachen vertauscht\?/);
 assert.equal(languageDirectionQuestion({sourceLanguage:'Automatisch',targetLanguage:'Deutsch'},'Deutsch').proposedLanguage,'Englisch');
 assert.equal(languageDirectionQuestion({sourceLanguage:'Automatisch',targetLanguage:'Englisch'},'english').proposedLanguage,'Deutsch');
 assert.equal(languageDirectionQuestion({sourceLanguage:'Arabisch',targetLanguage:'Deutsch'},'Arabisch'),null,'a normal direction asks nothing');
 assert.equal(languageDirectionQuestion({targetLanguage:'Deutsch'},'Automatisch'),null,'an unknown detection asks nothing');
 assert.equal(languageDirectionQuestion({targetLanguage:'Arabisch',languageDirectionDecided:true},'Arabisch'),null,'asked only once');
});

test('Answers name the target language in German, English or Arabic',()=>{
 const question=languageDirectionQuestion({sourceLanguage:'Englisch',targetLanguage:'Arabisch'},'Arabisch');
 const target=answer=>decideLanguageDirection(question,{answer}).targetLanguage;
 assert.equal(target('Bitte ins Deutsche übersetzen'),'Deutsch');
 assert.equal(target('aus dem Arabischen ins Deutsche'),'Deutsch','the document language is not the new target');
 assert.equal(target('translate it into German'),'Deutsch');
 assert.equal(target('ترجم إلى الألمانية'),'Deutsch');
 assert.equal(target('Englisch'),'Englisch');
 assert.equal(target('Ja'),'Englisch','yes uses the suggestion');
 assert.equal(target(question.suggestion),'Englisch');
 assert.equal(target('Nein, so lassen'),'Arabisch');
 assert.equal(target('Arabisch'),'Arabisch','naming the current target keeps it');
 assert.equal(decideLanguageDirection(question,{answer:'Deutsch'}).sourceLanguage,'Arabisch','the source becomes the detected language');
 assert.deepEqual(mentionedLanguages('Türkisch oder Französisch'),['Türkisch','Französisch']);
 assert.equal(languageName('arabic'),'Arabisch');
});

test('Answering the question changes the job languages and keeps the simple-mode round open',async()=>{
 const runs=[];
 const queue=new TranslationQueue(async payload=>{runs.push(structuredClone(payload.metadata));if(runs.length===1)return {requiresInput:true,questions:[languageDirectionQuestion(payload.metadata,'Arabisch')],detected:{sourceLanguage:'Arabisch'}};return {text:'ok'};},{});
 const job=queue.add({owner:'owner',requestId:'r1',payload:{model:'m',files:[{name:'fictional.pdf',type:'application/pdf',bytes:Buffer.from('x')}],metadata:{sourceLanguage:'Deutsch',targetLanguage:'Arabisch',clarifications:[]},contextLibrarySnapshot:{schema:3}}});
 await waitFor(()=>queue.find(job.id,'owner').status==='awaiting_answers');
 const waiting=queue.find(job.id,'owner');
 queue.answer(job.id,'owner',[{id:waiting.questions[0].id,answer:'Er soll ins Deutsche übersetzen'}]);
 assert.equal(waiting.targetLanguage,'Deutsch');
 assert.equal(waiting.payload.metadata.targetLanguage,'Deutsch');assert.equal(waiting.payload.metadata.sourceLanguage,'Arabisch');
 assert.equal(waiting.payload.metadata.languageDirectionDecided,true);
 assert.equal(waiting.payload.contextLibrarySnapshot,undefined,'the context is resolved again for the new target');
 assert.equal(simpleRoundClosed(waiting.payload.metadata,'simple'),false,'the language question is not the question round');
 await waitFor(()=>runs.length===2);
 assert.equal(runs[1].targetLanguage,'Deutsch');
});

test('The suggestion button applies the swap through a single confirmed answer',()=>{
 const question={...languageDirectionQuestion({sourceLanguage:'Deutsch',targetLanguage:'Arabisch'},'Arabisch'),id:'q-1'};
 const job={targetLanguage:'Arabisch',payload:{metadata:{sourceLanguage:'Deutsch',targetLanguage:'Arabisch',clarifications:[{context:question.context,answer:'Deutsch'}]}}};
 applyLanguageDirection(job,question,{answer:question.suggestion});
 assert.equal(job.targetLanguage,'Deutsch');assert.deepEqual(job.payload.metadata.clarifications,[]);
 assert.equal(applyLanguageDirection(job,{kind:'other'},{answer:'Englisch'}),null,'other questions change nothing');
});

test('The server asks before pinning the context and the interface offers no unreadable option',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 const ask=server.indexOf('languageDirectionQuestion(payload.metadata,payload.sourceExtraction.sourceLanguage)'),pin=server.indexOf('context=await pinJobContext(payload,{...payload.metadata,sourceLanguage:languageKey(payload.metadata.sourceLanguage)?payload.metadata.sourceLanguage:payload.sourceExtraction.sourceLanguage');
 assert.ok(ask>0&&pin>ask,'the direction is settled before the context is pinned');
 const queue=await readFile(new URL('../dist/queue.js',import.meta.url),'utf8');assert.match(queue,/q\.kind!=='language-direction'&&/);
 const copy=await readFile(new URL('../dist/question-copy.js',import.meta.url),'utf8');assert.match(copy,/q\.kind==='language-direction'/);
});

async function waitFor(check){for(let i=0;i<200;i++){if(check())return;await new Promise(resolve=>setTimeout(resolve,5));}throw new Error('timeout');}
