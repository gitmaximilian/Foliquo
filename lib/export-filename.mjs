// Server side of the export file names. The naming itself lives in dist/export-filename.mjs,
// so the browser and the local server name files the same way.
import {exportBaseName,asciiFileName} from '../dist/export-filename.mjs';
export {exportBaseName,exportFileName,documentTypeLabel,mainPersonName,fileNamePart,asciiFileName,languageCode} from '../dist/export-filename.mjs';

/** Base name for a finished job, from its detected document type, target language and recognised fields. */
export function jobExportBase(job){
 const result=job?.result||{},meta=job?.payload?.metadata||{},context=result.context||{};
 return exportBaseName({
  documentType:result.detected?.documentType||context.documentType||meta.documentType||'',
  targetLanguage:context.targetLanguage||job?.targetLanguage||meta.targetLanguage||'',
  fields:Array.isArray(result.fields)?result.fields:[]
 });
}

/** Content-Disposition with an ASCII fallback and the UTF-8 name (RFC 6266 / RFC 5987). */
export function contentDisposition(filename,fallback){
 const ascii=asciiFileName(filename,fallback);
 const encoded=encodeURIComponent(filename).replace(/['()*]/gu,character=>`%${character.charCodeAt(0).toString(16).toUpperCase()}`);
 return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}
