// Swapped languages. When the document is already written in the chosen target language, the
// source and target were most likely swapped. Foliquo then asks one structured question, and the
// answer really changes the job's languages. A free-text answer to a model question could not.
import {languageKey} from './context-keys.mjs';

export const LANGUAGE_DIRECTION_PREFIX='Sprachrichtung · ';
const NAMES={de:'Deutsch',en:'Englisch',ar:'Arabisch',fr:'Französisch',es:'Spanisch',it:'Italienisch',tr:'Türkisch'};
// Language names as people write them in an answer: German, English and Arabic, with inflections.
const MENTIONS={
 de:/\b(?:deutsch\w*|german)\b|الماني/u,
 en:/\b(?:englisch\w*|english)\b|انجليزي|انكليزي|إنجليزي|إنكليزي/u,
 ar:/\b(?:arabisch\w*|arabic)\b|عربي/u,
 fr:/\b(?:franzosisch\w*|french)\b|فرنسي/u,
 es:/\b(?:spanisch\w*|spanish)\b|اسباني|إسباني/u,
 it:/\b(?:italienisch\w*|italian)\b|ايطالي|إيطالي/u,
 tr:/\b(?:turkisch\w*|turkish)\b|تركي/u
};
const KEEP=/^(?:nein|no|nee|لا)\b|so lassen|beibehalten|unverandert|nicht tauschen|keep|leave it|don.?t swap|لا تبدل|ابق/u;
const normalized=value=>String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().replace(/\s+/gu,' ').trim();

/** Canonical (German) name of a supported language, or '' when unknown. */
export function languageName(value){return NAMES[languageKey(value)]||'';}

/** Supported languages named in a free-text answer, in the order they appear. */
export function mentionedLanguages(text){
 const value=normalized(text),found=[];
 for(const [key,pattern]of Object.entries(MENTIONS)){const match=value.match(pattern);if(match)found.push([match.index,NAMES[key]]);}
 return found.sort((a,b)=>a[0]-b[0]).map(([,name])=>name);
}

/** The question to ask when the detected document language equals the chosen target language. */
export function languageDirectionQuestion(metadata={},detectedLanguage=''){
 if(metadata.languageDirectionDecided)return null;
 const detected=languageName(detectedLanguage),target=languageName(metadata.targetLanguage);
 if(!detected||detected!==target)return null;
 const chosenSource=languageName(metadata.sourceLanguage);
 const proposed=chosenSource&&chosenSource!==detected?chosenSource:detected==='Deutsch'?'Englisch':'Deutsch';
 return {
  kind:'language-direction',
  question:`Das Dokument ist auf ${detected}, als Zielsprache ist aber ${target} eingestellt. Sind die Sprachen vertauscht? Mit „Vorschlag übernehmen“ wird ${proposed} die Zielsprache. Du kannst auch eine andere Zielsprache nennen oder mit „Nein“ bei ${target} bleiben.`,
  context:`${LANGUAGE_DIRECTION_PREFIX}${detected} → ${target}`,
  suggestion:proposed,
  detectedLanguage:detected,proposedLanguage:proposed,targetLanguage:target,
  fileIndex:0,page:1,box:null
 };
}

/** The languages that follow from an answer: a named language wins, "no" keeps, anything else swaps. */
export function decideLanguageDirection(question,answer){
 const detected=question.detectedLanguage,keep={sourceLanguage:detected,targetLanguage:question.targetLanguage,swapped:false};
 if(answer?.unreadable)return keep;
 const text=String(answer?.answer??answer??'');
 const mentioned=mentionedLanguages(text),named=mentioned.filter(name=>name!==detected);
 if(named.length)return {sourceLanguage:detected,targetLanguage:named.at(-1),swapped:named.at(-1)!==question.targetLanguage};
 if(mentioned.includes(question.targetLanguage)||KEEP.test(normalized(text)))return keep;
 return {sourceLanguage:detected,targetLanguage:question.proposedLanguage,swapped:true};
}

/** Applies a language-direction answer to a queued job before it runs again. */
export function applyLanguageDirection(job,question,answer){
 if(question?.kind!=='language-direction'||!job?.payload)return null;
 const decision=decideLanguageDirection(question,answer),meta=job.payload.metadata;
 meta.sourceLanguage=decision.sourceLanguage;meta.targetLanguage=decision.targetLanguage;meta.languageDirectionDecided=true;
 job.targetLanguage=decision.targetLanguage;
 // The decision lives in the metadata. It is not an answer to the simple-mode question round.
 meta.clarifications=(meta.clarifications||[]).filter(item=>item.context!==question.context);
 // The context library was resolved for the old target language; resolve it again.
 delete job.payload.contextLibrarySnapshot;delete job.payload.contextSnapshot;
 return decision;
}
