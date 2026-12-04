import {protectionConflicts} from './protection.mjs';
import {proposeRevision,rememberVersion} from './revisions.mjs';
import {diagnosticFor,readableError} from './diagnostics.mjs';
import {reviewableSourceInventory} from './source-inventory.mjs';
import {approveRevisionRetry,interruptRevisionTask,revisionUnknownSegments} from './revision-segments.mjs';
function sourceInventorySnapshot(value,document,review){const inventory=reviewableSourceInventory(value,document,{review});if(!inventory)return null;return {schema:inventory.schema,truncated:inventory.truncated===true,ocrIncomplete:inventory.ocrIncomplete===true,summary:inventory.summary,items:inventory.items.map(({sourceText,targetText,...item})=>item)};}
// A result explains its own frozen context, including after a global rule edit
// or a historical restore. Never join this DTO against today's workspace rules.
export function ruleTraceSnapshot(job){
 const context=job.result?.context||{},resolution=context.ruleResolution,applied=context.appliedRules||[];
 const decisions=(resolution?.decisions||[]).map(({id,version,title,state,scope,reason,by})=>({id,version,title,state,scope:structuredClone(scope||{}),...(reason?{reason}:{}),...(by?{by:[...by]}:{})}));
 return {available:Array.isArray(resolution?.decisions),contextVersion:context.contextVersion||null,pinnedAt:context.contextPinnedAt||null,libraryVersion:context.ruleLibraryVersion||null,
  appliedRules:applied.map(({id,version,effect})=>{const term=effect?.kind==='terminology'&&context.terms?.find(item=>item.id===effect.glossaryId);return {id,version,effect:structuredClone(effect),...(term?{terminologyPair:{source:term.source,target:term.target,version:term.version||1}}:{})};}),decisions,
  exceptions:{excludedRuleIds:[...(context.ruleExceptions?.excludedRuleIds||context.excludedRuleIds||decisions.filter(item=>item.state==='excluded').map(item=>item.id))],layoutOverrides:structuredClone(context.ruleExceptions?.layoutOverrides||context.ruleLayoutOverrides||{})}};
}
export function reviewSummarySnapshot(job){
 const review=job.review||{},checks=job.result?.checks||[],inventory=reviewableSourceInventory(job.result?.sourceInventory,job.result?.document,{review}),open=checks.filter(item=>!item.confirmed),report=job.result?.preflight;
 return {version:review.version||1,total:checks.length,checked:checks.length-open.length,open:open.length,criticalOpen:open.filter(item=>item.severity==='critical'||['name','date','number','consistency'].includes(item.kind)).length,
  coverageOpen:inventory?.summary.open??null,coverageLimited:inventory?.truncated===true||inventory?.ocrIncomplete===true,layoutIssues:(report?.issues?.length||0)+(report?.browserIssues?.length||0),layoutOpen:report?.visualConfirmed===true?0:(report?.issues?.length||0)+(report?.browserIssues?.length||0),layoutReviewed:report?.visualConfirmed===true,
  pending:{busy:Boolean(review.busy),proposal:Boolean(review.proposal),questions:Boolean(review.hasQuestions),revision:Boolean(review.segmentedRevision||review.ruleApplication)},
  userReviewed:Number.isInteger(review.finalizedVersion)&&review.finalizedVersion===review.version,
  // Exported without the optional "checked against the original" note: the export is final, the note is not claimed.
  acknowledged:Number.isInteger(review.finalizedVersion)&&review.finalizedVersion===review.version&&review.finalReviewSummary?.acknowledged!==false};
}
// Reviews live with their owning job and expire with its documents; no browser storage.
export function reviewState(job){
 if(job.status!=='succeeded'||!job.result)throw new Error('Die Übersetzung ist noch nicht fertig oder nicht mehr verfügbar.');
 if(!job.review)job.review={version:1,busy:false,hasQuestions:false,messages:[{role:'assistant',text:'Deine Übersetzung ist bereit. Beschreibe deine Änderungen hier. Ich aktualisiere die Vorschau; du lädst die finale Fassung herunter, wenn du zufrieden bist.'}],requests:[],error:null,diagnostic:null,finalizedVersion:null};
 return job.review;
}
export function reviewSnapshot(job){const r=reviewState(job),task=r.segmentedRevision,revisionProgress=task?{state:task.status,total:task.segments?.length||0,complete:(task.segments||[]).filter(segment=>segment.status==='complete').length,unknown:revisionUnknownSegments(task).length}:null;return {jobId:job.id,targetLanguage:typeof job.targetLanguage==='string'?job.targetLanguage:'',documentType:typeof job.result?.documentType==='string'?job.result.documentType:'',version:r.version,busy:r.busy,hasQuestions:r.hasQuestions,fieldQuestion:r.fieldQuestion||null,messages:r.messages,error:r.error,diagnostic:r.diagnostic,finalizedVersion:r.finalizedVersion,revisionProgress,ruleApplicationPending:Boolean(r.ruleApplication),learningOffer:job.learningOffer||null,styleReferences:job.result.context?.appliedLearning||[],checks:job.result.checks||[],protectedFields:job.protectedFields||[],regions:job.result.regions||[],references:job.result.references||[],sourceInventory:sourceInventorySnapshot(job.result.sourceInventory,job.result.document,r),clarifications:Array.isArray(job.result.context?.clarifications)?job.result.context.clarifications.map(({questionId,question,answer,unreadable,automatic})=>({questionId,question,answer,unreadable:unreadable===true,...(automatic===true?{automatic:true}:{})})):null,ruleTrace:ruleTraceSnapshot(job),reviewSummary:reviewSummarySnapshot(job),preflight:job.result.preflight||null,dossierId:job.result.context?.dossierId||null,fields:job.result.fields||[],practice:job.practice||null,versions:(r.versions||[]).map(({text,document,translationSegments,checks,fields,context,detected,regions,references,sourceInventory,...v})=>v),proposal:r.proposal?{changes:r.proposal.changes,createdAt:r.proposal.createdAt,protectedConflicts:protectionConflicts(job,r.proposal.result)}:null};}
export async function applyReview(job,{prompt,version,requestId,staged=false,resume=false,confirmUnknown=false},revise,build,onDiagnostic=()=>{}){
 const r=reviewState(job);
 if((resume!==true&&(typeof prompt!=='string'||!prompt.trim()||prompt.length>4000))||!Number.isInteger(version)||typeof requestId!=='string'||!/^[a-zA-Z0-9-]{1,100}$/.test(requestId))throw new Error('Bitte eine Änderung mit maximal 4000 Zeichen eingeben.');
 if(r.requests.includes(requestId))return reviewSnapshot(job);
 if(r.proposal)throw new Error('Bitte zuerst den Änderungsvorschlag übernehmen oder verwerfen.');
 if(r.busy)throw new Error('Für diesen Auftrag wird bereits eine Änderung bearbeitet.');
 if(version!==r.version)throw new Error('Die Vorschau wurde inzwischen aktualisiert. Bitte den Chat neu öffnen.');
 if(resume===true)approveRevisionRetry(r.segmentedRevision,{confirmUnknown:confirmUnknown===true});else if(r.segmentedRevision?.status==='interrupted')throw new Error('Bitte die unterbrochene Überarbeitung fortsetzen oder verwerfen.');
 r.requests.push(requestId);r.requests=r.requests.slice(-20);r.busy=true;r.error=null;r.diagnostic=null;if(resume!==true){r.messages.push({role:'user',text:prompt.trim()});r.messages=r.messages.slice(-30);}
 try{
  const update=await revise(job,r.messages);
  if(update.requiresInput){r.hasQuestions=true;r.messages.push({role:'assistant',text:update.questions.map(q=>`${q.question}${q.context?'\n'+q.context:''}`).join('\n\n')});}
  else {const result=await build(update,job.result); // Commit only when both exports exist.
  if(!result.pdf||!result.word)throw new Error('Die neue Fassung konnte nicht vollständig erstellt werden.');
  if(staged){proposeRevision(job,result);}else{rememberVersion(job);job.result=result;job.resultBytes=Buffer.byteLength(JSON.stringify(result));r.version++;r.hasQuestions=false;r.finalizedVersion=null;r.messages.push({role:'assistant',text:'Änderung übernommen. Die Vorschau zeigt die neue Fassung. Du kannst weitere Änderungen anfordern oder die finalen Dateien herunterladen.'});rememberVersion(job);}if(r.segmentedRevision?.status==='complete')delete r.segmentedRevision;}
 }catch(error){if(r.segmentedRevision&&r.segmentedRevision.status!=='needs_input'){interruptRevisionTask(r.segmentedRevision);r.segmentedRevision.status='interrupted';}r.diagnostic=diagnosticFor(error,{stage:'review',jobId:job.id,model:job.model});r.error=readableError(error,r.diagnostic);r.messages.push({role:'assistant',text:'Die Änderung konnte nicht übernommen werden. Die bisherige Fassung bleibt erhalten. '+r.error});onDiagnostic(r.diagnostic);
 }finally{r.busy=false;job.finishedAt=Date.now();job.reviewBytes=Buffer.byteLength(JSON.stringify(r));}
 return reviewSnapshot(job);
}
export function finalReview(job,version,{acknowledged=true}={}){const r=reviewState(job);if(version!==r.version)throw new Error('Bitte die aktuelle Vorschau laden, bevor du final herunterlädst.');r.finalReviewSummary={...reviewSummarySnapshot(job),userReviewed:true,acknowledged:acknowledged!==false,...(acknowledged!==false?{acknowledgedAt:Date.now()}:{exportedAt:Date.now()})};r.finalizedVersion=r.version;job.finishedAt=Date.now();return job.result;}
