import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {exportBaseName,exportFileName,documentTypeLabel,mainPersonName,fileNamePart,asciiFileName,jobExportBase,contentDisposition} from '../lib/export-filename.mjs';

// Fictional people only.
const birthFields=[
 {label:'Name des Vaters',kind:'name',source:'كريم مثال',translated:'Karim Beispiel'},
 {label:'Name des Kindes',kind:'name',source:'ماكس مثال',translated:'Max Mustermann'},
 {label:'Name der Mutter',kind:'name',source:'سلمى مثال',translated:'Salma Beispiel'},
 {label:'Standesbeamter',kind:'name',source:'',translated:'Erika Muster'},
 {label:'Geburtsdatum',kind:'date',source:'01.01.2020',translated:'01.01.2020'}
];

test('Export names use the document type in the target language and the main person',()=>{
 const expected={Deutsch:'Geburtsurkunde_Max-Mustermann',Englisch:'Birth-Certificate_Max-Mustermann',Arabisch:'شهادة-ميلاد_Max-Mustermann',Französisch:'Acte-de-naissance_Max-Mustermann',Spanisch:'Certificado-de-nacimiento_Max-Mustermann',Italienisch:'Certificato-di-nascita_Max-Mustermann',Türkisch:'Doğum-belgesi_Max-Mustermann'};
 for(const [targetLanguage,name]of Object.entries(expected))assert.equal(exportBaseName({documentType:'Geburtsurkunde',targetLanguage,fields:birthFields}),name,targetLanguage);
 assert.equal(exportFileName({documentType:'Geburtsurkunde',targetLanguage:'Deutsch',fields:birthFields},'pdf'),'Geburtsurkunde_Max-Mustermann.pdf');
 assert.equal(documentTypeLabel('Birth certificate','Deutsch'),'Geburtsurkunde','an English or Arabic detection still maps to the target language');
 assert.equal(documentTypeLabel('شهادة الميلاد','Englisch'),'Birth Certificate');
 assert.equal(documentTypeLabel('Führungszeugnis','Englisch'),'Police Clearance Certificate','the specific type wins over Zeugnis');
 assert.equal(documentTypeLabel('Scheidungsurkunde','Englisch'),'Divorce Certificate');
 assert.equal(documentTypeLabel('Reisepass','Arabisch'),'جواز سفر');
});

test('The main person is the holder or the child, never parents or officials',()=>{
 assert.equal(mainPersonName(birthFields),'Max Mustermann');
 assert.equal(mainPersonName([{label:'Vorname',kind:'name',translated:'Lina'},{label:'Familienname',kind:'name',translated:'Beispiel'},{label:'Vorname des Vaters',kind:'name',translated:'Omar'}]),'Lina Beispiel');
 assert.equal(mainPersonName([{label:'Name des Vaters',kind:'name',translated:'Omar Beispiel'},{label:'Name',kind:'name',translated:'Sami Beispiel'}]),'Sami Beispiel');
 assert.equal(mainPersonName([{label:'Inhaber',kind:'name',source:'Nora Fiktiv',translated:''}]),'Nora Fiktiv','the source value is used when no translated value exists');
 assert.equal(mainPersonName([{label:'Name',kind:'name',translated:'[unleserlich]'}]),'','unreadable values are not used');
 assert.equal(mainPersonName([{label:'Name des Vaters',kind:'name',translated:'Omar Beispiel'}]),'');
});

test('A missing name or an unknown type falls back without guessing',()=>{
 assert.equal(exportFileName({documentType:'Geburtsurkunde',targetLanguage:'Deutsch'},'pdf'),'Geburtsurkunde.pdf');
 assert.equal(exportFileName({documentType:'',targetLanguage:'Deutsch'},'docx'),'Dokument.docx');
 assert.equal(exportFileName({documentType:'Automatisch',targetLanguage:'Englisch'},'zip'),'Document.zip');
 assert.equal(exportFileName({documentType:'Mietvertrag',targetLanguage:'Deutsch'},'pdf'),'Mietvertrag.pdf','a German type stays as detected for German');
 assert.equal(exportFileName({documentType:'Mietvertrag',targetLanguage:'Englisch'},'pdf'),'Document.pdf');
 assert.equal(exportFileName({documentType:'Mietvertrag',targetLanguage:'Arabisch'},'pdf'),'مستند.pdf');
});

test('File names are safe on every system',()=>{
 assert.equal(fileNamePart('../A/B: C*D?"E<F>G|H'),'A-B-C-D-E-F-G-H');
 assert.equal(fileNamePart('Max_Mustermann'),'Max-Mustermann','underscores stay reserved for the separator');
 assert.equal(fileNamePart('Evil‮gpj.exe'),'Evilgpj.exe','bidirectional overrides are removed');
 assert.equal(fileNamePart('a\u0000b\nc'),'abc');
 assert.equal(fileNamePart('CON'),'CON-');
 assert.equal(Array.from(fileNamePart('ا'.repeat(200))).length,60);
 assert.equal(exportFileName({documentType:'Reisepass',targetLanguage:'Deutsch',personName:'   '},'pdf'),'Reisepass.pdf');
 assert.equal(asciiFileName('Führerschein_Jörg-Weiß.pdf'),'Fuhrerschein_Jorg-Weiss.pdf');
 assert.equal(asciiFileName('شهادة-ميلاد_عمر.pdf'),'foliquo-translation.pdf');
});

test('Content-Disposition carries the UTF-8 name and an ASCII fallback',()=>{
 assert.equal(contentDisposition('Führerschein_Jörg-Weiß.pdf'),"attachment; filename=\"Fuhrerschein_Jorg-Weiss.pdf\"; filename*=UTF-8''F%C3%BChrerschein_J%C3%B6rg-Wei%C3%9F.pdf");
 const arabic=contentDisposition('شهادة-ميلاد_عمر.pdf');assert.match(arabic,/^attachment; filename="foliquo-translation\.pdf"; filename\*=UTF-8''/);
 assert.equal(decodeURIComponent(arabic.split("UTF-8''")[1]),'شهادة-ميلاد_عمر.pdf');
 assert.match(contentDisposition("Carte-d'identité.pdf"),/Carte-d%27identit%C3%A9\.pdf/);
});

test('Job exports read the detected type, the target language and the recognised fields',()=>{
 const job={targetLanguage:'Englisch',payload:{metadata:{targetLanguage:'Englisch'}},result:{detected:{documentType:'Geburtsurkunde'},context:{targetLanguage:'Englisch'},fields:birthFields}};
 assert.equal(jobExportBase(job),'Birth-Certificate_Max-Mustermann');
 assert.equal(jobExportBase({payload:{metadata:{targetLanguage:'Deutsch',documentType:'Führerschein'}},result:{}}),'Führerschein');
 assert.equal(jobExportBase(null),'Dokument');
});

test('Server and browser use the shared naming module',async()=>{
 const server=await readFile(new URL('../server.mjs',import.meta.url),'utf8');
 assert.match(server,/'\/export-filename\.mjs':'export-filename\.mjs'/);
 assert.doesNotMatch(server,/'uebersetzung\.(pdf|docx)'|filename=\\?"foliquo-translation|'application\/pdf','foliquo-translation|foliquo-final-v/);
 const app=await readFile(new URL('../dist/app.js',import.meta.url),'utf8'),connection=await readFile(new URL('../dist/connection.js',import.meta.url),'utf8'),review=await readFile(new URL('../dist/review.js',import.meta.url),'utf8'),queue=await readFile(new URL('../dist/queue.js',import.meta.url),'utf8');
 assert.match(app,/import\('\/export-filename\.mjs'\)/);
 assert.match(connection,/function responseFileName\(/);
 for(const source of [review,queue])assert.match(source,/responseFileName\(response,/);
});
