'use strict';
// JUET B.Tech CSE, CourseCurriculumBT_CSE.pdf, semester tables on pages 1–4.
// The detailed syllabi use four alternate codes. Accept those as search aliases.
const Curriculum=(()=>{
 const version='JUET-CSE-1';
 const aliases={
  MA101:['Mathematics','Maths'],PH101:['Physics'],PH102:['Physics'],PH201:['Physics Lab'],PH202:['Physics Lab'],
  CS101:['Programming','C Programming'],MA104:['MA105','Discrete Maths'],EC101:['Electrical'],
  EC201:['EC203'],ME202:['ME203','Engineering Drawing'],CS102:['OOP','OOPS'],CS202:['OOP Lab','OOPS Lab'],
  CS103:['DSA','DS'],CS203:['DSA Lab','DS Lab'],CS104:['DBMS','Database Management Systems'],
  CS204:['CI204','DBMS Lab'],EC106:['Digital Systems','DSM'],GE101:['EVS'],HS103:['Decision Making'],
  CS106:['Algorithms','DAA'],CS107:['COA','Computer Organization and Architecture','Computer Organisation'],
  CS108:['ML'],CS209:['ML Lab'],CS109:['CN'],CS110:['TOC'],CS111:['OS'],CS112:['CD']
 };
 // [Code, title, credits, type, elective pool]. A blank code means the table lists none.
 const semesters=[
  [
   ['MA101','Engineering Mathematics',4],['PH101','Engineering Physics-1',4],
   ['HS101','English',3],['CS101','Computer Programming',4],
   ['PH201','Engineering Physics Lab-1',1,'Lab'],['CS201','Computer Programming Lab',2,'Lab'],
   ['ME201','Workshop Practices',1.5,'Lab'],['','Value Added Course-1',0,'Value added','Value']
  ],
  [
   ['HS104','Life Skills and Effective Communication',2],['MA104','Discrete Mathematics',4],
   ['PH102','Engineering Physics-2',4],['EC101','Electrical Science',4],
   ['CS102','Object Oriented Programming',4],['PH202','Engineering Physics Lab-2',1,'Lab'],
   ['EC201','Electrical Science Lab',1,'Lab'],['CS202','Object Oriented Programming Lab',1,'Lab'],
   ['ME202','Engineering Drawing and Design Lab',1.5,'Lab'],['','Value Added Course-2',0,'Value added','Value']
  ],
  [
   ['HS103','Techniques for Decision Making',3],['CS103','Data Structures',4],
   ['EC106','Digital Systems and Microprocessors',4],['CS104','Database Systems',4],
   ['GE101','Environmental Science',0,'Audit'],['CS203','Data Structures Lab',1,'Lab'],
   ['EC206','Digital Systems and Microprocessors Lab',1,'Lab'],['CS204','Database Systems Lab',1,'Lab'],
   ['CS205','UI/UX Lab',1,'Lab'],['CS206','Advanced Programming Lab-I',1,'Lab'],
   ['','Value Added Course-3',0,'Value added','Value']
  ],
  [
   ['','HSS Elective-1',3,'Elective','HSS'],['CS105','Software Engineering',3],
   ['CS106','Algorithms and Problem Solving',4],['CS107','Computer Organisation and Architecture',4],
   ['CS108','Machine Learning',3],['CS207','Algorithms Lab',1,'Lab'],
   ['CS208','Computer Organisation and Architecture Lab',1,'Lab'],
   ['CS209','Machine Learning Lab',1,'Lab'],['CS210','Mobile Application Development Lab',1,'Lab']
  ],
  [
   ['','HSS Elective-2',3,'Elective','HSS'],['MA106','Probability Theory and Random Processes',4],
   ['','Discipline Elective-1',3,'Elective','CS'],['CS109','Computer Networks',3],
   ['CS110','Theory of Computation',4],['','Science Elective',3,'Elective','Science'],
   ['CS211','Minor Project-1',3,'Project'],['CS212','Computer Networks Lab',1,'Lab'],
   ['CS213','Open Source Software Lab',1,'Lab'],['CS214','Advanced Programming Lab-II',1,'Lab'],
   ['','Value Added Course-4',0,'Value added','Value']
  ],
  [
   ['','HSS Elective-3',3,'Elective','HSS'],['CS111','Operating Systems',4],
   ['CS112','Compiler Design',3],['','Discipline Elective-2',3,'Elective','CS'],
   ['CS215','Minor Project-2',3,'Project'],['CS216','Operating Systems Lab',1,'Lab'],
   ['CS217','Advanced Programming Lab-III',1,'Lab']
  ],
  [
   ['','Open Elective-1',3,'Elective','Open'],['','CS Elective-3',3,'Elective','CS'],
   ['','CS Elective-4',3,'Elective','CS'],['','CS Elective-5',3,'Elective','CS'],
   ['CS218','Major Project Part-I',4,'Project'],['CS001','Summer Training Viva',0,'Qualifying']
  ],
  [
   ['','Open Elective-2',3,'Elective','Open'],['','CS Elective-6',3,'Elective','CS'],
   ['','CS Elective-7',3,'Elective','CS'],['CS219','Major Project Part-II',8,'Project']
  ]
 ];
 // Only one course occupies each slot. No order or open-elective choices are inferred.
 const options={
  Value:[['HS001','Human Values and Professional Ethics'],['HS003','Concept of Project Management'],
   ['HS002','Professional Communication Practice'],['HS004','Indian Constitution & Traditional Knowledge']],
  HSS:[['HS304','Concepts of Digital Marketing'],['HS301','Concepts of Economics'],
   ['HS305','Logical & Quantitative Technique'],['HS303','Knowledge Management']],
  Science:[['','Operation Research'],['','Science of Web'],['','Number System and Cryptography'],
   ['','Fuzzy Systems and Applications'],['PH301','Introduction to Quantum Computing'],
   ['PH302','Nano Science'],['PH303','Materials Science and Applications'],['CH303','Biochemistry']],
  CS:['Maths for Artificial Intelligence','Big Data Systems','Artificial Intelligence','Data Analysis and Visualization',
   'Neural Networks','Cryptography','Blockchain Technology','Intrusion Detection and Prevention Systems','Software Testing',
   'Web Engineering','Full Stack Development','Mobile Application Development','Natural Language Processing',
   'Soft Computing','Data Science','Digital Signal Processing','Statistical Inferences','Information Retrieval Systems',
   'Login in Computer Science','Augmented and Virtual Reality','Data Mining'].map((name,i)=>['CS'+(301+i),name])
 };
 const types=['Theory','Lab','Project','Elective','Audit','Value added','Qualifying','Subject'];
 const nonCredit=kind=>['Audit','Value added','Qualifying'].includes(kind);
 const label=(code,name)=>code?code+' · '+name:name;
 const norm=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
 const matches=(subject,row)=>[row.name,row.code,label(row.code,row.name),row.original,...(aliases[row.code]||[])].some(v=>v&&norm(subject)===norm(v));
 const path=(branch,year,semester)=>[branch,year,semester].join('_');
 function documentFor(semester){
  const courses=semesters[semester-1].map(([code,name,credits,kind='Theory',pool=''],i)=>({
   slot:'s'+semester+'r'+(i+1),code,name,credits,kind,pool
  }));
  return {version,branch:'CSE',year:Math.ceil(semester/2),semester,courses,names:courses.map(x=>x.name)};
 }
 function rows(doc){
  const list=Array.isArray(doc?.courses)?doc.courses:[],seen=new Set();
  return (doc?.names||[]).filter(n=>typeof n==='string'&&n.trim()).map((name,i)=>{
   const x=list.find(x=>x?.name===name)||{},kind=types.includes(x.kind)?x.kind:'Subject';
   const slot=typeof x.slot==='string'&&/^[a-zA-Z0-9-]{1,44}$/.test(x.slot)&&!seen.has(x.slot)?x.slot:'row'+i;
   seen.add(slot);
   return {slot,name,kind,link:typeof x.link==='string'?x.link:'',code:typeof x.code==='string'?x.code:'',pool:x.pool==='Open'||Object.hasOwn(options,x.pool)?x.pool:'',
    credits:nonCredit(kind)?0:Number.isFinite(x.credits)&&x.credits>=0&&x.credits<=100?x.credits:null};
  });
 }
 function withChoices(doc,picks={}){
  return rows(doc).map(r=>{
   const chosen=picks[r.slot];
   if(!chosen||!r.pool)return r;
   if(r.pool==='Open')return {...r,original:r.name,name:chosen};
   const item=options[r.pool]?.find(([code,name])=>label(code,name)===chosen);
   return item?{...r,original:r.name,code:item[0],name:item[1]}:r;
  });
 }
 return {version,aliases,options,types,nonCredit,label,matches,path,documentFor,rows,withChoices};
})();
