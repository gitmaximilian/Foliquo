// Export file names: <document type in the target language>_<main person>.<extension>,
// for example Geburtsurkunde_Max-Mustermann.pdf or Birth-Certificate_Max-Mustermann.pdf.
// Shared by the local server (lib/export-filename.mjs) and the browser. No Node.js APIs here.

const LANGUAGES={de:['de','deutsch','german'],en:['en','englisch','english'],ar:['ar','arabisch','arabic','العربية'],fr:['fr','franzosisch','french'],es:['es','spanisch','spanish'],it:['it','italienisch','italian'],tr:['tr','turkisch','turkish']};

// Keep Arabic spellings comparable: drop marks and tatweel, unify alef, ya and ta marbuta.
function normalize(value){
 return String(value||'').normalize('NFKD').replace(/\p{M}/gu,'').replace(/ـ/gu,'').replace(/[أإآ]/gu,'ا').replace(/ى/gu,'ي').replace(/ة/gu,'ه').toLowerCase().replace(/[^\p{L}\p{N}]+/gu,' ').trim();
}
// "^word" matches a whole word only; other keywords match anywhere.
function matches(value,keywords){
 const text=normalize(value),padded=` ${text} `;
 return keywords.some(keyword=>keyword.startsWith('^')?padded.includes(` ${normalize(keyword.slice(1))} `):text.includes(normalize(keyword)));
}

export function languageCode(language){const value=normalize(language);for(const [code,aliases]of Object.entries(LANGUAGES))if(aliases.includes(value))return code;return '';}

// Order matters: more specific types come first (Führungszeugnis before Zeugnis, divorce before marriage).
const TYPES=[
 {keys:['scheidung','divorce','divorcio','divorzio','bosanma','طلاق'],names:{de:'Scheidungsurkunde',en:'Divorce Certificate',ar:'وثيقة طلاق',fr:'Acte de divorce',es:'Certificado de divorcio',it:'Certificato di divorzio',tr:'Boşanma belgesi'}},
 {keys:['sterbeurkunde','todesurkunde','death','deces','defuncion','^morte','olum','وفاه'],names:{de:'Sterbeurkunde',en:'Death Certificate',ar:'شهادة وفاة',fr:'Acte de décès',es:'Certificado de defunción',it:'Certificato di morte',tr:'Ölüm belgesi'}},
 {keys:['heirat','eheurkunde','eheschliessung','marriage','mariage','matrimonio','evlilik','زواج'],names:{de:'Heiratsurkunde',en:'Marriage Certificate',ar:'عقد زواج',fr:'Acte de mariage',es:'Certificado de matrimonio',it:'Certificato di matrimonio',tr:'Evlilik belgesi'}},
 {keys:['geburt','birth','naissance','nacimiento','nascita','dogum','ميلاد','ولاده'],names:{de:'Geburtsurkunde',en:'Birth Certificate',ar:'شهادة ميلاد',fr:'Acte de naissance',es:'Certificado de nacimiento',it:'Certificato di nascita',tr:'Doğum belgesi'}},
 {keys:['fuhrerschein','driving','driver','permis de conduire','permiso de conducir','patente','surucu','ehliyet','رخصه قياده','رخصه سوق'],names:{de:'Führerschein',en:'Driving Licence',ar:'رخصة قيادة',fr:'Permis de conduire',es:'Permiso de conducir',it:'Patente di guida',tr:'Sürücü belgesi'}},
 {keys:['aufenthalt','residence permit','titre de sejour','permiso de residencia','permesso di soggiorno','oturma','اقامه'],names:{de:'Aufenthaltstitel',en:'Residence Permit',ar:'تصريح إقامة',fr:'Titre de séjour',es:'Permiso de residencia',it:'Permesso di soggiorno',tr:'Oturma izni'}},
 {keys:['reisepass','^pass','passport','passeport','pasaporte','passaporto','pasaport','جواز'],names:{de:'Reisepass',en:'Passport',ar:'جواز سفر',fr:'Passeport',es:'Pasaporte',it:'Passaporto',tr:'Pasaport'}},
 {keys:['personalausweis','ausweis','identity','identite','identidad','identita','kimlik','هويه','بطاقه شخصيه'],names:{de:'Personalausweis',en:'Identity Card',ar:'بطاقة هوية',fr:'Carte d’identité',es:'Documento de identidad',it:'Carta d’identità',tr:'Kimlik kartı'}},
 {keys:['familienbuch','familienregister','familienstand','family register','family book','family record','livret de famille','libro de familia','stato di famiglia','nufus kayit','قيد عائلي','بيان عائلي','دفتر عائلي'],names:{de:'Familienregister',en:'Family Register',ar:'قيد عائلي',fr:'Livret de famille',es:'Libro de familia',it:'Stato di famiglia',tr:'Nüfus kayıt örneği'}},
 {keys:['meldebescheinigung','melde','registration','domicile','empadronamiento','residenza','ikamet','سكن'],names:{de:'Meldebescheinigung',en:'Registration Certificate',ar:'شهادة سكن',fr:'Attestation de domicile',es:'Certificado de empadronamiento',it:'Certificato di residenza',tr:'İkametgah belgesi'}},
 {keys:['fuhrungszeugnis','police','criminal record','casier','antecedentes','casellario','adli sicil','حسن سيره','غير محكوم','سجل عدلي'],names:{de:'Führungszeugnis',en:'Police Clearance Certificate',ar:'شهادة حسن سيرة وسلوك',fr:'Extrait de casier judiciaire',es:'Certificado de antecedentes penales',it:'Certificato del casellario giudiziale',tr:'Adli sicil kaydı'}},
 {keys:['arbeitszeugnis','arbeitsbescheinigung','employment','work certificate','certificat de travail','certificado laboral','certificato di lavoro','calisma belgesi','شهاده خبره'],names:{de:'Arbeitszeugnis',en:'Employment Reference',ar:'شهادة خبرة',fr:'Certificat de travail',es:'Certificado laboral',it:'Certificato di lavoro',tr:'Çalışma belgesi'}},
 {keys:['hochschul','universit','bachelor','master','diplom','degree','laurea','lisans','جامعي','جامعه','بكالوريوس','ليسانس','ماجستير'],names:{de:'Hochschulzeugnis',en:'Degree Certificate',ar:'شهادة جامعية',fr:'Diplôme universitaire',es:'Título universitario',it:'Diploma di laurea',tr:'Diploma'}},
 {keys:['zeugnis','school','scolaire','escolar','scolastic','pagella','karne','okul','مدرسي','ثانويه','بكالوريا'],names:{de:'Schulzeugnis',en:'School Certificate',ar:'شهادة مدرسية',fr:'Certificat scolaire',es:'Certificado escolar',it:'Certificato scolastico',tr:'Okul belgesi'}}
];
const GENERIC={de:'Dokument',en:'Document',ar:'مستند',fr:'Document',es:'Documento',it:'Documento',tr:'Belge'};
const UNKNOWN_TYPES=['','automatisch','automatic','auto','dokument','document','unknown','unbekannt','urkunde','sonstiges','other'];

/** The document type in the target language. Unknown types keep the detected German name for German, otherwise a generic word. */
export function documentTypeLabel(documentType,targetLanguage){
 const code=languageCode(targetLanguage)||'de',type=TYPES.find(entry=>matches(documentType,entry.keys));
 if(type)return type.names[code]||type.names.en;
 if(code==='de'&&!UNKNOWN_TYPES.includes(normalize(documentType))&&String(documentType||'').trim().length<=80)return String(documentType).trim();
 return GENERIC[code]||GENERIC.en;
}

// Labels of people who appear on a document without being its subject.
const OTHER_PEOPLE=['vater','mutter','eltern','father','mother','parent','^pere','^mere','^padre','^madre','^baba','^anne','standesbeamt','beamt','officer','registrar','official','zeuge','witness','temoin','testigo','testimone','aussteller','issued','behorde','authority','unterschrift','signature','arzt','doctor','hebamme','midwife','notar','notary','direktor','director','schulleiter','principal','dekan','dean','sachbearbeiter','clerk','sorgeberecht','guardian','vormund','اسم الاب','اسم الام','والد','الموظف','الشاهد','امين السجل','المختار'];
const HOLDER=['kind','child','inhaber','holder','titular','titulaire','antragsteller','applicant','schuler','student','absolvent','graduate','verstorben','deceased','neugeboren','newborn','enfant','nino','bambino','cocuk','المولود','صاحب','الطالب','المتوفي'];
const GIVEN=['vorname','given name','first name','forename','prenom','nombre de pila','^ad','الاسم الاول'];
const FAMILY=['familienname','nachname','surname','family name','last name','nom de famille','apellido','cognome','soyad','soyadi','اسم العائله','الكنيه','اللقب'];
const NAME_LABEL=['name','nom','nombre','nome','isim','^ad','soyad','اسم','الاسم'];

function fieldValue(field){
 const value=String(field?.translated||'').trim()||String(field?.source||'').trim();
 if(!value||/[[\]{}]|unleserlich|illegible|غير مقروء/iu.test(value))return '';
 return value.replace(/\s+/gu,' ').slice(0,80);
}
/** The document's main person: the holder, the child on a birth certificate, never the parents or the registrar. */
export function mainPersonName(fields=[]){
 const list=(Array.isArray(fields)?fields:[]).filter(field=>field&&typeof field==='object');
 let candidates=list.filter(field=>field.kind==='name');if(!candidates.length)candidates=list.filter(field=>matches(field.label,NAME_LABEL)&&!['date','number'].includes(field.kind));
 candidates=candidates.filter(field=>fieldValue(field)&&!matches(field.label,OTHER_PEOPLE));
 if(!candidates.length)return '';
 const given=field=>matches(field.label,GIVEN)&&!matches(field.label,FAMILY),family=field=>matches(field.label,FAMILY),part=field=>given(field)||family(field);
 const holderFull=candidates.find(field=>matches(field.label,HOLDER)&&!part(field));if(holderFull)return fieldValue(holderFull);
 const holderGiven=candidates.find(field=>given(field)&&matches(field.label,HOLDER)),holderFamily=candidates.find(field=>family(field)&&matches(field.label,HOLDER));
 if(holderGiven&&holderFamily)return `${fieldValue(holderGiven)} ${fieldValue(holderFamily)}`;
 const full=candidates.find(field=>!part(field));if(full)return fieldValue(full);
 const first=candidates.find(given),last=candidates.find(family);
 if(first&&last)return `${fieldValue(first)} ${fieldValue(last)}`;
 return fieldValue(first||last);
}

const RESERVED=/^(con|prn|aux|nul|com\d|lpt\d)$/iu;
function cut(value,limit){return Array.from(value).slice(0,limit).join('');}
/** One safe part of a file name: no path or control characters, spaces as hyphens, no underscores (they separate the parts). */
export function fileNamePart(value,limit=60){
 const cleaned=String(value||'').normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,'').replace(/[\\/:*?"<>|_]+/gu,' ').replace(/\s+/gu,'-').replace(/-+/gu,'-').replace(/^[-.\s]+|[-.\s]+$/gu,'');
 const part=cut(cleaned,limit).replace(/[-.\s]+$/gu,'');
 return RESERVED.test(part)?`${part}-`:part;
}

/** File name without extension, e.g. Geburtsurkunde_Max-Mustermann. A missing name leaves only the document type. */
export function exportBaseName({documentType='',targetLanguage='',fields=[],personName=''}={}){
 const type=fileNamePart(documentTypeLabel(documentType,targetLanguage))||fileNamePart(GENERIC[languageCode(targetLanguage)]||GENERIC.en),person=fileNamePart(personName||mainPersonName(fields));
 return person?`${type}_${person}`:type;
}
export function exportFileName(options,extension){return `${exportBaseName(options)}.${String(extension||'').replace(/^\./u,'')}`;}

/** ASCII-only fallback for the plain filename= parameter of Content-Disposition. */
export function asciiFileName(name,fallback='foliquo-translation'){
 const dot=name.lastIndexOf('.'),extension=dot>0?name.slice(dot):'',base=(dot>0?name.slice(0,dot):name).replace(/ß/gu,'ss').normalize('NFKD').replace(/\p{M}/gu,'').replace(/[^A-Za-z0-9_-]+/gu,'-').replace(/-+/gu,'-').replace(/^[-_]+|[-_]+$/gu,'');
 const parts=base.split('_').filter(Boolean);
 return `${parts.length?parts.join('_'):fallback}${extension.replace(/[^A-Za-z0-9.]/gu,'')}`;
}
