// Desktop downloads. WebView2 on Windows reports a temporary GUID name (`<guid>.tmp`) for blob
// downloads, so the desktop window would offer that name in its save dialog. The desktop page
// therefore hands a finished file to the local service once and downloads it again from a
// one-time loopback URL whose last path segment and Content-Disposition carry the real name.
import {randomBytes} from 'node:crypto';
import {createReadStream,createWriteStream} from 'node:fs';
import {mkdtemp,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {Transform} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export const DESKTOP_DOWNLOAD_PATH='/api/desktop-download';
export const DESKTOP_DOWNLOAD_ROUTE=/^\/api\/desktop-download\/([a-f0-9]{48})\/[^/]*$/;
const LIFETIME=10*60*1000,LIMIT=4*1024**3,FALLBACK='foliquo-download';

/** A file name without path, control or reserved characters. */
export function downloadName(value){
 let name=String(value??'');try{name=decodeURIComponent(name);}catch{}
 name=name.normalize('NFC').replace(/[\p{Cc}\p{Cf}\\/:*?"<>|]+/gu,'').replace(/^[\s.]+|[\s.]+$/gu,'');
 return Array.from(name).slice(0,160).join('')||FALLBACK;
}

function contentType(value){const type=String(value||'').split(';')[0].trim().toLowerCase();return /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(type)?type:'application/octet-stream';}

export function createDesktopDownloads({lifetime=LIFETIME,limit=LIMIT,now=Date.now,directory:root=tmpdir()}={}){
 const entries=new Map();let directory=null;
 const remove=entry=>rm(entry.path,{force:true}).catch(()=>{});
 const sweep=()=>{for(const [token,entry]of entries)if(entry.expiresAt<=now()){entries.delete(token);void remove(entry);}};
 return {
  get size(){sweep();return entries.size;},
  /** Stores the request body for one later download by the same session. */
  async stage(req,{session}){
   sweep();
   if(Number(req.headers['content-length'])>limit)throw Object.assign(new Error('Die Datei ist zu groß für den Download.'),{status:413});
   const name=downloadName(req.headers['x-foliquo-filename']),type=contentType(req.headers['content-type']);
   directory??=await mkdtemp(join(root,'foliquo-download-'));
   const token=randomBytes(24).toString('hex'),path=join(directory,token);let bytes=0;
   const counter=new Transform({transform(chunk,_encoding,callback){bytes+=chunk.length;callback(bytes>limit?Object.assign(new Error('Die Datei ist zu groß für den Download.'),{status:413}):null,chunk);}});
   try{await pipeline(req,counter,createWriteStream(path,{flags:'wx',mode:0o600}));}
   catch(error){await rm(path,{force:true}).catch(()=>{});throw error;}
   entries.set(token,{path,name,type,bytes,session,expiresAt:now()+lifetime});
   return {url:`${DESKTOP_DOWNLOAD_PATH}/${token}/${encodeURIComponent(name)}`,name};
  },
  /** Returns the staged file once, only to the session that staged it. */
  take(token,session){sweep();const entry=entries.get(token);if(!entry||entry.session!==session)return null;entries.delete(token);return entry;},
  /** Streams a taken file and deletes it afterwards. */
  serve(res,entry,disposition){
   res.writeHead(200,{'Content-Type':entry.type,'Content-Length':entry.bytes,'Content-Disposition':disposition,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'});
   const stream=createReadStream(entry.path);
   res.once('close',()=>{stream.destroy();void remove(entry);});
   stream.once('error',()=>res.destroy());
   stream.pipe(res);
  },
  async close(){entries.clear();if(directory){const current=directory;directory=null;await rm(current,{recursive:true,force:true}).catch(()=>{});}}
 };
}
