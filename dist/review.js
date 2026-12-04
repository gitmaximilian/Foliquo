let reviewDownloadInProgress=false;
let reviewHadProposal=false,reviewUnavailable=false,reviewJobId=null,reviewData=null,reviewUrl=null,reviewTimer=null,reviewLoading=false,reviewSubmitting=false,reviewMessageSignature='',reviewPreviewVersion=null,reviewResumeAttempted=false;
function reviewCopy(key,values={}){const template=typeof window!=='undefined'?(window.TOCRI18n?.t(key)||key):key;return Object.entries(values).reduce((text,[name,value])=>text.replaceAll(`{${name}}`,String(value)),template);}
const localizedReviewMessages=new Set([
 'Deine Übersetzung ist bereit. Beschreibe deine Änderungen hier. Ich aktualisiere die Vorschau; du lädst die finale Fassung herunter, wenn du zufrieden bist.',
 'Direkte Korrektur übernommen. Kein Modellaufruf. Bitte die neue Fassung prüfen.',
 'Änderung übernommen. Die Vorschau zeigt die neue Fassung. Du kannst weitere Änderungen anfordern oder die finalen Dateien herunterladen.',
 'Änderungsvorschlag bereit. Prüfe die Unterschiede und übernimm die gewünschten Änderungen.',
 'Frühere Fassung als neue Version wiederhergestellt.',
 'Ausgewählte Änderungen übernommen. Bitte die neue Fassung prüfen.',
 'Die unterbrochene Überarbeitung wurde verworfen. Die bisherige Fassung bleibt erhalten.'
]);
function reviewMessageText(message){return message.role==='assistant'&&localizedReviewMessages.has(message.text)?reviewCopy(message.text):message.text;}
function renderReviewMessages(messages){
 const signature=JSON.stringify([window.TOCRI18n?.getLocale?.()||'',messages]);if(signature===reviewMessageSignature)return;reviewMessageSignature=signature;
 $('#review-messages').replaceChildren(...messages.map(message=>{const item=document.createElement('article');item.className=`review-message ${message.role==='user'?'from-user':'from-assistant'}`;const label=document.createElement('strong');label.textContent=reviewCopy(message.role==='user'?'Du':'Foliquo');const text=document.createElement('p');text.textContent=reviewMessageText(message);item.append(label,text);return item;}));$('#review-messages').scrollTop=$('#review-messages').scrollHeight;
}
window.addEventListener('translateocr-locale',()=>{if(!reviewData)return;renderReviewControls();renderReviewMessages(reviewData.messages);localizeReviewPageControls();});
function rememberReview(id){try{if(id)sessionStorage.setItem('translateocr-review-job',id);else sessionStorage.removeItem('translateocr-review-job');}catch{}}
function resumeReviewWorkspace(jobs){if(reviewResumeAttempted||reviewJobId)return;reviewResumeAttempted=true;let id;try{id=sessionStorage.getItem('translateocr-review-job');}catch{}if(id&&jobs.some(j=>j.id===id&&j.hasResult)){if(!$('#studio-view').hidden)void openReviewWorkspace(id);}else if(id)rememberReview(null);}
async function openReviewWorkspace(id,{historyMode='push'}={}){
 clearTimeout(reviewTimer);reviewHadProposal=false;reviewUnavailable=false;reviewJobId=id;
 // A finished job opened for review stays on the desk; the studio returns to the upload for the next document.
 if(typeof featuredJobId==='string'&&featuredJobId===id&&queueState?.jobs?.find(job=>job.id===id)?.status==='succeeded'){featuredJobId='';try{sessionStorage.removeItem('translateocr-featured-job');}catch{}}
reviewData=null;reviewPreviewVersion=null;reviewMessageSignature='';$('#review-other-formats').open=false;$('#review-rule-options').open=false;rememberReview(id);view('review',{historyMode});$('#review-error').textContent='';$('#review-names').textContent='Deine Übersetzung wird geladen …';$('#review-messages').replaceChildren();$('#review-prompt').value='';resizeReviewPrompt();
 $('#review-pdf').removeAttribute('src');$('#review-text').textContent='';if(reviewUrl){URL.revokeObjectURL(reviewUrl);reviewUrl=null;}renderReviewControls();await loadReview(true);
}
function renderReviewControls(){
 const progress=reviewData?.revisionProgress,interrupted=progress?.state==='interrupted',busy=reviewUnavailable||!reviewData||reviewData.busy||reviewSubmitting||reviewData.proposal||interrupted;$('#review-busy').hidden=!reviewData?.busy&&!reviewSubmitting;$('#review-send').disabled=busy;$('#review-prompt').disabled=busy;
 $('#review-revision-controls').hidden=!progress;$('#review-revision-progress').textContent=progress?reviewCopy('{complete} von {total} Abschnitten gespeichert.',{complete:progress.complete,total:progress.total}):'';$('#review-revision-warning').textContent=interrupted?reviewCopy(progress.unknown?'Ein unterbrochener Aufruf kann bei Fortsetzung erneut Kontingent oder API-Kosten verbrauchen. Mit „Fortsetzen“ bestätigst du die Wiederholung.':'Gespeicherte Abschnitte bleiben erhalten.'):progress?.state==='needs_input'?reviewCopy('Bitte beantworte die Rückfrage für diesen Abschnitt.'):'';
 $('#review-revision-resume').hidden=!interrupted;$('#review-revision-discard').hidden=!['interrupted','needs_input'].includes(progress?.state);$('#review-revision-cancel').hidden=!reviewData?.busy||!progress;$('#review-revision-resume').disabled=reviewUnavailable||reviewSubmitting;$('#review-revision-discard').disabled=reviewUnavailable||reviewSubmitting||Boolean(reviewData?.busy);$('#review-revision-cancel').disabled=reviewUnavailable||!reviewData?.busy;
 const blocked=reviewDownloadInProgress||reviewUnavailable||!reviewData?.result||window.TOCRSourceInventory?.isSaving||window.TOCRReviewGuide?.isSaving;for(const id of ['review-final-pdf','review-final-word','review-final-both'])$("#"+id).disabled=blocked;
 $('#review-version').textContent=reviewData?reviewCopy('Version {version}',{version:reviewData.version}):reviewCopy('Wird geladen');
 const current=reviewData?.reviewSummary;
 const simple=simpleReviewMode();
 let status=simple?'Deine Übersetzung ist fertig. Du kannst sie jetzt herunterladen.':'Prüfe diese Fassung bei Bedarf am Original. Die Bestätigung beim Download ist optional.';
 if(reviewData?.hasQuestions)status='Für die Änderung ist eine Antwort nötig. Du kannst die gespeicherte Fassung weiter prüfen und herunterladen.';
 else if(reviewData?.proposal)status='Ein Änderungsvorschlag wartet auf deine Entscheidung. Der Download enthält die gespeicherte Fassung.';
 else if(reviewData?.busy||reviewSubmitting)status='Foliquo bearbeitet deine Änderung. Der Download enthält die gespeicherte Fassung.';
 else if(interrupted)status='Die Änderung wurde unterbrochen. Du kannst sie fortsetzen oder die gespeicherte Fassung herunterladen.';
 else if(current?.userReviewed)status=current.acknowledged===false?'Diese Fassung wurde heruntergeladen und ist bereit zum Export.':'Diese Fassung wurde geprüft und ist bereit zum Export.';
 $('#review-final-status').textContent=reviewCopy(reviewUnavailable?'Dieser Auftrag ist abgelaufen. Bitte zurückgehen und die Dateien erneut hochladen.':!reviewData?.result?'Die Übersetzung wird geladen …':status);
 const certificationChoice=window.TOCRCertification?.choices?.()||{},certifiedExport=certificationChoice.enabled===true||certificationChoice.excerpt===true;
 $('#review-final-both').textContent=reviewCopy(certifiedExport&&!current?.acknowledged?'Prüfen und herunterladen (PDF + Word)':'PDF und Word herunterladen');
 window.TOCRRuleApplication?.update(reviewData);renderLearningOffer(reviewData);
}
function renderLearningOffer(snapshot){
 const card=$('#learning-offer'),button=$('#review-learning-finish'),offer=snapshot?.learningOffer,state=offer?.state;
 const known=['offered','preflight','analyzing','pending_review','interrupted','active','dismissed','removed'].includes(state);
 card.hidden=!['offered','preflight','analyzing','pending_review','interrupted','active'].includes(state);
 button.hidden=Boolean(snapshot?.learningPromptDisabled)||known||!snapshot?.result||!snapshot?.reviewSummary?.userReviewed||snapshot?.hasQuestions||snapshot?.busy||snapshot?.proposal;
 button.disabled=reviewUnavailable||reviewSubmitting;
 $('#learning-offer-actions').hidden=!['offered','preflight'].includes(state);
 $('#learning-preflight').hidden=state!=='preflight';
 $('#learning-offer-copy').hidden=state!=='offered';
 $('#learning-offer-status').textContent=state==='analyzing'?'Die vollständige Musteranalyse läuft. Bereits abgeschlossene Abschnitte werden lokal gesichert.':state==='pending_review'?'Analyse abgeschlossen. Prüfe die erkannten Regeln im Bereich Anlernen, bevor du sie aktivierst.':state==='interrupted'?'Die Analyse wurde unterbrochen. Gesicherte Abschnitte bleiben erhalten; du kannst sie im Bereich Anlernen fortsetzen.':state==='active'?'Dieses Muster ist freigegeben und kann bei passenden neuen Aufträgen helfen.':'';
 if(state==='preflight'){
  const p=offer.preflight||{},locale=window.TOCRI18n?.getLocale?.()||'de',providers={de:{chatgpt:'ChatGPT-Konto',openai:'OpenAI API',anthropic:'Anthropic API',deepseek:'DeepSeek API'},en:{chatgpt:'ChatGPT account',openai:'OpenAI API',anthropic:'Anthropic API',deepseek:'DeepSeek API'},ar:{chatgpt:'حساب ChatGPT',openai:'واجهة OpenAI API',anthropic:'واجهة Anthropic API',deepseek:'واجهة DeepSeek API'}};const provider=providers[locale]?.[offer.provider]||offer.provider;
  const layoutLine=locale==='ar'?`يشمل تخطيط ملف Word النهائي (${p.finishedTranslationPages||0} صفحة)`:(locale==='en'?`Includes finished Word layout (${p.finishedTranslationPages||0} pages)`:`Enthält Layout der fertigen Word-Datei (${p.finishedTranslationPages||0} Seiten)`),pageLine=locale==='ar'?`${p.sourcePages||0} صفحة أصلية + ${p.finishedTranslationPages||0} صفحة نهائية · نحو ${offer.requests} طلبات نموذج`:(locale==='en'?`${p.sourcePages||0} source pages + ${p.finishedTranslationPages||0} finished pages · about ${offer.requests} model requests`:`${p.sourcePages||0} Originalseiten + ${p.finishedTranslationPages||0} fertige Seiten · etwa ${offer.requests} Modellanfragen`);
  $('#learning-preflight-summary').textContent=`${pageLine} · ${provider} · ${offer.model} · ${layoutLine}`;
  $('#learning-preflight-content').textContent=p.content||'';$('#learning-preflight-standard').textContent=p.standard||'';
 }
}

function renderLearningFeedback(styles,snapshot){const locale=window.TOCRI18n?.getLocale?.()||'de',copy={prompt:locale==='en'?'After downloading, tell us whether this sample helped.':locale==='ar'?'بعد التنزيل، أخبرنا إن كان هذا النموذج مفيداً.':'Nach dem Download kurz bewerten: Hat dieses Muster geholfen?',helpful:locale==='en'?'Helpful':locale==='ar'?'مفيد':'Hilfreich',rejected:locale==='en'?'Did not fit':locale==='ar'?'لم يناسب':'Passte nicht',saved:locale==='en'?'Feedback saved.':locale==='ar'?'تم حفظ الملاحظات.':'Rückmeldung gespeichert.',individual:locale==='en'?'Rate individual rules (optional)':locale==='ar'?'قيّم القواعد الفردية (اختياري)':'Einzelne Regeln bewerten (optional)',aggregate:(counts={})=>locale==='en'?`Across ${counts.eligibleUses||0} finalized uses · ${counts.explicitHelpful||0} helpful · ${counts.explicitRejected||0} did not fit. Votes only change the order of matching patterns.`:locale==='ar'?`عبر ${counts.eligibleUses||0} استخدامات نهائية · ${counts.explicitHelpful||0} مفيد · ${counts.explicitRejected||0} لم يناسب. تؤثر التقييمات فقط في ترتيب الأنماط المتطابقة.`:`Bei ${counts.eligibleUses||0} finalen Nutzungen · ${counts.explicitHelpful||0} hilfreich · ${counts.explicitRejected||0} passte nicht. Bewertungen ändern nur die Reihenfolge passender Muster.`};const rows=[];for(const style of styles){const row=document.createElement('div');row.className='review-style-reference';const info=document.createElement('p');info.textContent=`${style.name} · ${style.documentType} · ${style.targetLanguage} · ${style.reason}`;row.append(info);const counts=document.createElement('p');counts.className='muted learning-feedback-summary';counts.textContent=copy.aggregate(style.feedbackCounts);row.append(counts);const actions=document.createElement('div');actions.className='review-learning-feedback';actions.append(document.createTextNode(copy.prompt));for(const outcome of ['helpful','rejected']){const button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=outcome==='helpful'?copy.helpful:copy.rejected;button.disabled=!style.feedbackAvailable||reviewUnavailable||reviewSubmitting;button.setAttribute('aria-pressed',String(style.outcome===outcome));button.onclick=()=>void sendLearningFeedback(style,outcome,copy.saved);actions.append(button);}if(style.outcome){const status=document.createElement('span');status.className='muted';status.textContent=copy.saved;actions.append(status);}row.append(actions);if(style.ruleFeedback?.length){const details=document.createElement('details');details.className='review-rule-feedback';const summary=document.createElement('summary');summary.textContent=copy.individual;details.append(summary);for(const rule of style.ruleFeedback){const ruleRow=document.createElement('div');ruleRow.className='review-learning-feedback';const text=document.createElement('span');text.textContent=rule.text;ruleRow.append(text);const ruleCounts=document.createElement('small');ruleCounts.className='muted learning-feedback-summary';ruleCounts.textContent=copy.aggregate(rule.feedbackCounts);ruleRow.append(ruleCounts);for(const outcome of ['helpful','rejected']){const button=document.createElement('button');button.type='button';button.className='text-button';button.textContent=outcome==='helpful'?copy.helpful:copy.rejected;button.disabled=!style.feedbackAvailable||reviewUnavailable||reviewSubmitting;button.setAttribute('aria-label',`${button.textContent}: ${rule.text}`);button.setAttribute('aria-pressed',String(rule.outcome===outcome));button.onclick=()=>void sendLearningFeedback({...style,ruleId:rule.id},outcome,copy.saved);ruleRow.append(button);}details.append(ruleRow);}row.append(details);}rows.push(row);}$('#review-style-details').replaceChildren(...rows);}
async function sendLearningFeedback(style,outcome,savedMessage){try{await localRequest(`/api/jobs/${reviewJobId}/learning-feedback`,{version:reviewData.version,entryId:style.id,profileVersion:style.profileVersion,...(style.ruleId?{ruleId:style.ruleId}:{}),outcome});await loadReview();toast(savedMessage);}catch(error){$('#review-error').textContent=error.message;}}
function renderReview(snapshot){
 if(!snapshot.result&&reviewData?.jobId===snapshot.jobId&&reviewData.version===snapshot.version&&reviewData.result)snapshot={...snapshot,result:reviewData.result,names:snapshot.names||reviewData.names};
 reviewData=snapshot;$('#review-proposal').hidden=!snapshot.proposal;$('#review-messages').hidden=snapshot.messages.length===1&&snapshot.messages[0].role==='assistant';if(snapshot.proposal&&!reviewHadProposal){$('#revision-card').open=true;}reviewHadProposal=Boolean(snapshot.proposal);$('#review-error').textContent=reviewCopy(snapshot.error||'');const styles=snapshot.styleReferences||[];$('#review-style-indicator').hidden=!styles.length;if(styles.length){$('#review-style-indicator summary').textContent=styles.length===1?reviewCopy('Stil aus einem Muster verwendet'):reviewCopy('Stil aus {count} Mustern verwendet',{count:styles.length});renderLearningFeedback(styles,snapshot);}else $('#review-style-details').replaceChildren();
 renderReviewMessages(snapshot.messages);
 let glossaryInfo=$('#review-glossary-info');if(!glossaryInfo){glossaryInfo=document.createElement('details');glossaryInfo.id='review-glossary-info';glossaryInfo.className='review-style-indicator';$('#review-style-indicator').after(glossaryInfo);}const terms=snapshot.result?.context?.terms||[],decisions=snapshot.result?.context?.glossaryConflictDecisions||[];glossaryInfo.hidden=!terms.length&&!decisions.length;glossaryInfo.replaceChildren();if(terms.length||decisions.length){const summary=document.createElement('summary');summary.textContent=`Glossar im Auftrag · ${terms.length} Begriffe`;glossaryInfo.append(summary);const list=document.createElement('ul');for(const term of terms){const item=document.createElement('li');item.textContent=`${term.source} → ${term.target}`;list.append(item);}for(const decision of decisions){const item=document.createElement('li');item.textContent=`Konfliktentscheidung: ${decision.source} → ${decision.target}`;list.append(item);}glossaryInfo.append(list);}
 if(snapshot.result){
  $('#review-preview-note').textContent=reviewCopy(snapshot.result.context?.layout?.includeOriginals===false?'PDF ohne Originalanhang · Word mit derselben bearbeitbaren Übersetzung':'PDF und Word mit den Originalseiten nach der Übersetzung');$('#review-names').textContent=snapshot.names.join(' · ');$('#review-text').textContent=snapshot.result.text;
 if(reviewPreviewVersion!==snapshot.version){reviewPreviewVersion=snapshot.version;if(snapshot.previewTransport==='download-stream')void loadReviewPDF(snapshot.jobId,snapshot.version);else void setReviewPDF(snapshot.result.pdf);}queueResultCache.delete(reviewJobId);
 }
 if(typeof renderInspector==='function')renderInspector(snapshot);if(typeof renderStudio==='function')renderStudio(snapshot);if(typeof renderWorkflow==='function')renderWorkflow(snapshot);globalThis.window?.TOCRReviewGuide?.render(snapshot);globalThis.window?.TOCRCertification?.render(snapshot);globalThis.window?.TOCRReviewProposal?.render(snapshot);
 renderReviewControls();
}
async function loadReview(preview=false){
 if(!reviewJobId||reviewUnavailable)return;const id=reviewJobId;if(reviewLoading){reviewTimer=setTimeout(()=>loadReview(preview),500);return;}reviewLoading=true;
 try{let snapshot=await localRequest(`/api/jobs/${id}/review${preview?'?preview=1&stream=1':''}`).then(r=>r.json());if(id!==reviewJobId)return;if(!snapshot.result&&reviewPreviewVersion!==snapshot.version)snapshot=await localRequest(`/api/jobs/${id}/review?preview=1&stream=1`).then(r=>r.json());if(id!==reviewJobId)return;renderReview(snapshot);}
 catch(error){if(id===reviewJobId){$('#review-error').textContent=error.message;if(error.status===401||/Auftrag nicht gefunden|nicht mehr verfügbar/.test(error.message)){reviewUnavailable=true;rememberReview(null);renderReviewControls();view('studio',{historyMode:'replace'});}for(const button of document.querySelectorAll('.review-final button'))button.disabled=true;}}
 finally{reviewLoading=false;if(id===reviewJobId&&!reviewUnavailable){clearTimeout(reviewTimer);reviewTimer=setTimeout(()=>loadReview(),reviewData?.busy?1500:3500);}}
}
$('#review-back').onclick=()=>{rememberReview(null);clearReviewPDF();reviewJobId=null;clearTimeout(reviewTimer);if(reviewUrl){URL.revokeObjectURL(reviewUrl);reviewUrl=null;}$('#review-pdf').removeAttribute('src');view('studio');};
function resizeReviewPrompt(){const field=$('#review-prompt');if(!field)return;field.style.height='auto';field.style.height=`${field.scrollHeight}px`;}
$('#review-prompt').addEventListener('input',resizeReviewPrompt);
$('#review-form').onsubmit=async event=>{
 event.preventDefault();if(reviewUnavailable||!reviewJobId||!reviewData||reviewData.busy||reviewSubmitting)return;const prompt=$('#review-prompt').value.trim();if(!prompt)return;
 const id=reviewJobId,version=reviewData.version;reviewSubmitting=true;$('#review-error').textContent='';renderReviewControls();
 try{const snapshot=await localRequest(`/api/jobs/${id}/review/edit`,{prompt,version,requestId:crypto.randomUUID()}).then(r=>r.json());if(id!==reviewJobId)return;$('#review-prompt').value='';resizeReviewPrompt();renderReview(snapshot);await loadReview(true);}
 catch(error){if(id===reviewJobId){$('#review-error').textContent=error.message;await loadReview();}}
 finally{reviewSubmitting=false;if(id===reviewJobId)renderReviewControls();}
};
async function reviewRevisionAction(action){
 if(!reviewJobId||!reviewData)return;const id=reviewJobId,version=reviewData.version,cancel=action==='cancel';if(!cancel)reviewSubmitting=true;$('#review-error').textContent='';renderReviewControls();
 try{const path=cancel?'cancel':'edit',data=cancel?{version}:action==='resume'?{resume:true,confirmUnknown:true,version,requestId:crypto.randomUUID()}:{discard:true,version};const snapshot=await localRequest(`/api/jobs/${id}/review/${path}`,data).then(r=>r.json());if(id!==reviewJobId)return;renderReview(snapshot);await loadReview(true);}
 catch(error){if(id===reviewJobId){$('#review-error').textContent=error.message;await loadReview();}}
 finally{if(!cancel)reviewSubmitting=false;if(id===reviewJobId)renderReviewControls();}
}
$('#review-revision-resume').onclick=()=>void reviewRevisionAction('resume');
$('#review-revision-discard').onclick=()=>void reviewRevisionAction('discard');
$('#review-revision-cancel').onclick=()=>void reviewRevisionAction('cancel');
async function learningOfferAction(action,extra={}){
 if(!reviewJobId||!reviewData)return;const id=reviewJobId,version=reviewData.version;$('#learning-offer-status').textContent=reviewCopy('Wird gespeichert …');
 try{const snapshot=await localRequest(`/api/jobs/${id}/learn`,{action,version,...extra}).then(r=>r.json());if(id!==reviewJobId)return;renderReview(snapshot);if(action==='start')toast(reviewCopy('Die Musteranalyse wurde gestartet.'));await loadReview(true);}
 catch(error){if(id===reviewJobId){$('#learning-offer-status').textContent='';$('#review-error').textContent=error.message;}}
}
$('#review-learning-finish').onclick=()=>void learningOfferAction('finish');
$('#learning-offer-add').onclick=()=>{
 if(!providerReady){window.openAISettings?.($('#review-learning-finish'));$('#learning-offer-status').textContent=reviewCopy('Verbinde zuerst einen Anbieter, um die Musteranalyse vorzubereiten.');return;}
 const model=$('#model')?.value;if(!model){window.openAISettings?.($('#review-learning-finish'));$('#learning-offer-status').textContent=reviewCopy('Bitte zuerst ein Modell auswählen.');return;}
 void learningOfferAction('prepare',{provider:activeProvider||'chatgpt',model});
};
$('#learning-offer-later').onclick=()=>void learningOfferAction('dismiss');
$('#learning-offer-never').onclick=()=>void learningOfferAction('never');
$('#learning-analysis-start').onclick=()=>void learningOfferAction('start',{provider:activeProvider||'chatgpt',model:$('#model')?.value,confirmed:true});
$('#learning-analysis-cancel').onclick=()=>void learningOfferAction('cancel');
$('#review-prompt').onkeydown=event=>{if(event.key==='Enter'&&(event.ctrlKey||event.metaKey)){event.preventDefault();$('#review-form').requestSubmit();}};
function reviewPreviewMode(mode){$('#review-pdf').hidden=mode!=='pdf';$('#review-text').hidden=mode!=='text';$('#review-show-pdf').classList.toggle('active',mode==='pdf');$('#review-show-text').classList.toggle('active',mode==='text');}
$('#review-show-pdf').onclick=()=>reviewPreviewMode('pdf');$('#review-show-text').onclick=()=>reviewPreviewMode('text');
function simpleReviewMode(){return document.documentElement.dataset.uiMode==='simple';}
async function downloadFinal(format){
 if(reviewDownloadInProgress||reviewUnavailable||!reviewData?.result)return;
 const id=reviewJobId,version=reviewData.version;
 reviewDownloadInProgress=true;
 try{
  // Certified translations keep the explicit human review. Otherwise the original check is optional:
  // Simple mode downloads at once, professional mode offers the check as an optional note.
  const certification=window.TOCRCertification?.choices()||{enabled:false},certified=certification.enabled===true||certification.excerpt===true;
  let acknowledged=Boolean(reviewData.reviewSummary?.acknowledged);
  if(!reviewData.reviewSummary?.userReviewed||certified&&!acknowledged){
   if(certified){if(window.TOCRReviewGuide&&!await window.TOCRReviewGuide.confirmFinal(reviewData,{required:true}))return;acknowledged=true;}
   else if(!simpleReviewMode()&&window.TOCRReviewGuide){const choice=await window.TOCRReviewGuide.confirmFinal(reviewData,{required:false});if(!choice)return;acknowledged=choice==='acknowledged';}
   else acknowledged=false;
  }
  if(id!==reviewJobId||version!==reviewData?.version){
   $('#review-error').textContent=reviewCopy('Bitte die aktuelle Vorschau laden, bevor du final herunterlädst.');
   return;
  }
  renderReviewControls();
  const response=await localRequest(`/api/jobs/${id}/review/finalize`,{version,format,acknowledged,certification});
  downloadBlob(await response.blob(),responseFileName(response,`foliquo-v${version}.${format==='bundle'?'zip':format==='pdf'?'pdf':'docx'}`));
  toast(reviewCopy('Finale Version {version} wird heruntergeladen.',{version}));
  window.TOCRCertification?.afterDownload();
  if(id===reviewJobId)await loadReview();
 }catch(error){if(id===reviewJobId)$('#review-error').textContent=error.message;}
 finally{reviewDownloadInProgress=false;renderReviewControls();}
}
$('#review-final-pdf').onclick=()=>downloadFinal('pdf');$('#review-final-word').onclick=()=>downloadFinal('word');$('#review-final-both').onclick=()=>downloadFinal('bundle');

async function loadReviewPDF(id,version){try{const response=await localRequest(`/api/jobs/${id}/download/pdf`),bytes=new Uint8Array(await response.arrayBuffer());if(id!==reviewJobId||reviewData?.version!==version)return;await setReviewPDF(bytes);}catch(error){if(id===reviewJobId&&reviewData?.version===version){$('#review-page-label').textContent='Vorschau nicht verfügbar';$('#review-preview-error').textContent=error.message||'Die PDF-Vorschau konnte nicht geladen werden. Die Textvorschau steht weiterhin zur Verfügung.';}}}
let reviewPDFViewer=null;
let pdfRenderer=null,pdfLoading=null,pdfDocument=null,pdfRenderTask=null,pdfPageIndex=1,pdfGeneration=0;
function localizeReviewPageControls(){if(!pdfDocument)return;const values={page:pdfPageIndex,total:pdfDocument.numPages};$('#review-page-label').textContent=reviewCopy('Seite {page} von {total}',values);$('#review-page-canvas canvas')?.setAttribute('aria-label',reviewCopy('PDF-Seite {page} von {total}',values));}
async function setReviewPDF(value){
 const generation=++pdfGeneration;$('#review-preview-error').textContent='';$('#review-page-label').textContent='Vorschau wird geladen …';$('#review-page-canvas').replaceChildren();pdfRenderTask?.cancel();if(pdfLoading)void pdfLoading.destroy();pdfDocument=null;
 try{pdfRenderer=pdfRenderer||await import('/vendor/pdfjs/pdf.mjs');pdfRenderer.GlobalWorkerOptions.workerSrc='/vendor/pdfjs/pdf.worker.mjs';if(generation!==pdfGeneration)return;
  const data=typeof value==='string'?Uint8Array.from(atob(value),c=>c.charCodeAt(0)):value;pdfLoading=pdfRenderer.getDocument({data,standardFontDataUrl:'/vendor/pdfjs/standard_fonts/',cMapUrl:'/vendor/pdfjs/cmaps/',cMapPacked:true,wasmUrl:'/vendor/pdfjs/wasm/',isEvalSupported:false});
  const doc=await pdfLoading.promise;if(generation!==pdfGeneration)return;pdfDocument=doc;pdfPageIndex=1;await renderReviewPDFPage();
 }catch(error){if(generation===pdfGeneration){$('#review-page-label').textContent='Vorschau nicht verfügbar';$('#review-preview-error').textContent='Die PDF-Vorschau konnte nicht geladen werden. Die Textvorschau steht weiterhin zur Verfügung.';}}
}
async function renderReviewPDFPage(){
 if(!pdfDocument)return;const generation=pdfGeneration,index=pdfPageIndex;pdfRenderTask?.cancel();
 try{const page=await pdfDocument.getPage(index);if(generation!==pdfGeneration||index!==pdfPageIndex)return;const width=Math.max(240,$('#review-page-canvas').clientWidth||500),base=page.getViewport({scale:1}),ratio=Math.min(2,window.devicePixelRatio||1),viewport=page.getViewport({scale:width/base.width*ratio});
  const canvas=document.createElement('canvas');canvas.width=Math.ceil(viewport.width);canvas.height=Math.ceil(viewport.height);canvas.style.width='100%';canvas.style.height='auto';canvas.setAttribute('aria-label',reviewCopy('PDF-Seite {page} von {total}',{page:index,total:pdfDocument.numPages}));reviewPDFViewer?.destroy();reviewPDFViewer=createSourceViewer($('#review-page-canvas'));reviewPDFViewer.setCanvas(canvas);
  localizeReviewPageControls();$('#review-page-prev').disabled=index===1;$('#review-page-next').disabled=index===pdfDocument.numPages;
  pdfRenderTask=page.render({canvas,viewport});await pdfRenderTask.promise;
 }catch(error){if(error.name!=='RenderingCancelledException'&&generation===pdfGeneration)$('#review-preview-error').textContent='Diese Seite konnte nicht dargestellt werden. Bitte die Textvorschau oder den PDF-Download verwenden.';}
}
$('#review-page-prev').onclick=()=>{if(pdfDocument&&pdfPageIndex>1){pdfPageIndex--;void renderReviewPDFPage();}};
$('#review-page-next').onclick=()=>{if(pdfDocument&&pdfPageIndex<pdfDocument.numPages){pdfPageIndex++;void renderReviewPDFPage();}};
let previewResizeTimer,lastPDFPreviewWidth=0;new ResizeObserver(entries=>{const width=entries[0]?.contentRect.width||0;if(Math.abs(width-lastPDFPreviewWidth)<1)return;lastPDFPreviewWidth=width;clearTimeout(previewResizeTimer);previewResizeTimer=setTimeout(()=>{if(!$('#review-pdf').hidden)void renderReviewPDFPage();},160);}).observe($('#review-pdf'));

function clearReviewPDF(){reviewPDFViewer?.destroy();reviewPDFViewer=null;pdfGeneration++;pdfRenderTask?.cancel();if(pdfLoading)void pdfLoading.destroy();pdfDocument=null;$('#review-page-canvas').replaceChildren();}
