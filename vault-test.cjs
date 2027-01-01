'use strict';
// Offline format and moderation checks. All URL tests are local string operations.
const {readFileSync}=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict'),vm=require('node:vm');
const ctx=vm.createContext({URL,TextDecoder});
for(const file of ['links.js','vault-files.js'])vm.runInContext(readFileSync(path.join(__dirname,file),'utf8'),ctx);
const {links,files}=vm.runInContext('({links:SharedLinks,files:VaultFiles})',ctx);
let checks=0;
function ok(value,message){assert.ok(value,message);checks++}
function rejected(fn,re){assert.throws(fn,re);checks++}
for(const value of ['https://www.instagram.com/reel/ExampleId/?igsh=abc-123','https://youtu.be/example?start=300','https://docs.google.com/presentation/d/example/edit#slide=id.x','https://www.youtube.com/shorts/demo','https://example.org/notes?pdf=a&b=2','https://github.com/Omraj-1405/StudyHub/']){
 ok(links.normalise(value)===value,'Keep video paths, query strings and fragments');
 links.check('Topic · '+value);
}
ok(links.normalise('instagram.com/reel/Examples_ABC/')==='https://instagram.com/reel/Examples_ABC/','Bare share destination');
ok(links.label('https://www.instagram.com/reel/Demo42/')==='Watch Instagram Reel','Reel action');
for(const raw of ['data:text/html,bad','javascript:alert(1)','file:///tmp/hi','https://good.test@unsafe.example/path','http://a b.com','https://127.0.0.1','https://bad\\path.com','https://user:pass@somesite.example']){
 ok(links.safe(raw)==='','Disallowed scheme, credentials or malformed destination');
}
for(const raw of ['https://example.xxx/path','www.example.porn/abc','HTTPS://Sub.PorNHub.EXAMPLE/watch','https://example.org/go?url=https%253A%252F%252Fexample.xxx%252F','https://example.org/go?next=https%3A%2F%2Fxvideos.example%2F','https://tinyurl.com/test','https://bit.ly/test','https://example.org/NSFW/demo','https://example.org/%70%6frn','http://xhamster.example/abc']){
 ok(!links.safe(raw),'Reject restricted or disguised destination');
 rejected(()=>links.check('Message '+raw+'!'),/blocked|original website/);
}
const body=Buffer.from('%PDF-1.4\n1 0 obj\nendobj\n%%EOF');
const ppt=Buffer.concat([Buffer.from([0xd0,0xcf,0x11,0xe0,0xa1,0xb1,0x1a,0xe1]),Buffer.from('PowerPoint Document','utf16le')]);
const slides=Buffer.from('PK\x03\x04[Content_Types].xml\0ppt/presentation.xml');
for(const [name,bytes] of [['sample.PDF',body],['slides.ppt',ppt],['Lecture 02.pptx',slides]]){
 const meta=files.check({name,size:bytes.length});
 files.validate(meta,bytes);checks++;
 rejected(()=>files.validate(meta,bytes.subarray(1)),/incomplete/);
 rejected(()=>files.validate(meta,Buffer.alloc(bytes.length)),/format/);
}
rejected(()=>files.check({name:'big.pdf',size:files.limit+1}),/6 MiB/);
rejected(()=>files.check({name:'empty.ppt',size:0}),/non-empty/);
rejected(()=>files.check({name:'fake.pdf.exe',size:100}),/non-empty/);
ok(files.descriptor({name:'folder/bad\u202e.pdf',size:100}).name==='folderbad.pdf','Safe download filename');
const macro=Buffer.concat([slides,Buffer.from('ppt/vbaProject.bin')]);
rejected(()=>files.validate({name:'test.pptx',size:macro.length},macro),/format/);
ok(files.partSize*files.maxParts===files.limit,'No partial commits at the maximum supported size');
console.log(checks+' Vault file and link checks passed');
