'use strict';
const Academics=(()=>{
 const term=(u=me())=>Campus.validKey(u.term)?u.term:'';
 const planFor=(u=me())=>Campus.plan(term(u));
 const keyOf=plan=>Curriculum.path(plan.branch,plan.year,plan.semester);
 const rows=(key=term(),u=me())=>Curriculum.withChoices(Campus.plan(key),u.selections?.[key]);
 const hasEarlier=u=>u.priorCredits>0||[...u.labs,...u.events,...u.cards,...u.courses].some(x=>!x.term);
 const forTerm=(items,key=term())=>items.filter(x=>(x.term||'')===key);
 const labs=()=>forTerm(me().labs);
 const events=()=>me().events.filter(e=>e.kind==='Personal'||(e.term||'')===term());
 const title=s=>`${s.branch} · Year ${s.year} · Semester ${s.semester}`;
 const total=list=>list.reduce((s,c)=>s+(c.credits||0),0);
 const summary=list=>`${list.length} subjects${list.some(x=>x.credits===null)?'':' · '+total(list)+' credits'}`;
 const note=sem=>({2:'Optional summer industrial training follows this semester.',4:'Four weeks of industrial training follow this semester.',6:'Six weeks of summer industrial training follow this semester. The viva is in Semester 7.'})[sem]||'';
 const choiceName=(r,picks)=>r.pool?picks?.[r.slot]||'':'';
 function semesterButton(label='Change semester'){
  return btn('open','semester',icon('calendar',16)+label,'secondary');
 }
 function courseList(list){
  return `<div class="syllabus">${list.map(x=>`<div class="syllabus-row">
    <span class="course-code">${esc(x.code||x.kind)}</span>
    <span class="grow">${esc(x.name)}${x.original?`<small>${esc(x.original)}</small>`:''}${x.link?' '+external(x.link,'Notes / PYQ ↗','Notes or PYQ for '+x.name,'inline-link'):''}</span>
    ${tag(Curriculum.nonCredit(x.kind)?x.kind:x.credits==null?x.kind:x.credits+' cr',x.kind==='Lab'?'green':'slate')}
   </div>`).join('')}</div>`;
 }
 function card(detailed=false){
  const active=planFor(),old=me().term==='legacy';
  if(!active)return `<section class="panel block term-banner"><div class="between wrap"><div>
   <h2>${old?'Earlier records':'Choose your semester'}</h2>
   <small>${old?'Viewing your work from before semester setup.':'Get your subjects, labs and credits by branch and year.'}</small></div>
   ${semesterButton('Select semester')}</div></section>`;
  const list=rows();
  return `<section class="panel block term-banner">
   <div class="between wrap"><div><div class="eyebrow">${esc(active.branch)} · Year ${active.year}</div>
   <h2>Semester ${active.semester} <span>${summary(list)}</span></h2></div>${semesterButton()}</div>
   ${detailed?`<details class="term-details" ${currentViewIsVault()?'open':''}>
    <summary>My subjects</summary>${courseList(list)}
    ${active.branch==='CSE'&&note(active.semester)?`<small>${note(active.semester)}</small>`:''}</details>`:''}
   </section>`;
 }
 function currentViewIsVault(){return current==='vault'}
 function selectionFields(key){
  const doc=Campus.plan(key),picks=me().selections?.[key]||{},list=Curriculum.rows(doc);
  const slots=list.filter(c=>c.pool);
  return `<div class="between wrap"><h3>${esc(title(doc))}</h3>${tag(summary(list))}</div>
   ${doc.branch!=='CSE'?'<small>Starter subjects for this branch. Check the list with your department.</small>':''}
   ${slots.length?`<div class="term-picks stack tight">
    <strong>Choose your courses</strong><small>Leave an option blank to choose later. Check which electives are offered to your batch.</small>
    ${slots.map(c=>{
     const name='pick_'+c.slot,selected=picks[c.slot]||'';
     if(c.pool==='Open')return field(c.name,name,selected,'placeholder="Enter the course offered by your department" maxlength="80"');
     const values=Curriculum.options[c.pool].map(([code,n])=>Curriculum.label(code,n));
     return `<label>${esc(c.name)}<select name="${esc(name)}"><option value="">Choose later</option>${opts(values,selected)}</select></label>`;
    }).join('')}</div>`:''}
   ${courseList(list.filter(c=>!c.pool))}
   ${doc.branch==='CSE'?`<small>${note(doc.semester)} Audit, qualifying and value-added courses carry no GPA credits.</small>`:''}`;
 }
 function dialog(){
  const s=Campus.suggested();
  return ['Choose your semester',form('semester',
   `<p class="muted">This sets your dashboard, notes, labs, calendar and grade tracker. You can switch back without losing work.</p>
   <div class="term-picker">
   ${select('Branch','branch',Campus.branchList,s.branch)}
   ${select('Year','year',[1,2,3,4],s.year)}
   ${select('Semester','semester',[s.year*2-1,s.year*2],s.semester)}</div>
   <div class="stack" id="term-preview">${selectionFields(keyOf(s))}</div>
   ${hasEarlier(me())?`<small>Work saved before setup stays in Earlier records.</small>${btn('study','old','Open earlier records','text-btn')}`:''}`,
   'Save semester')];
 }
 // Prompt after the workspace has opened, never during Firebase sign-in or a shared deep link.
 function welcome(){
  if(!live()||me().term||ui.termAsked||overlay)return;
  ui.termAsked=true;openModal('semester');
 }
 function change(el){
  if(!el.closest('.term-picker'))return false;
  const f=el.form.elements,y=+f.namedItem('year').value,sem=f.namedItem('semester');
  if(el.name==='year')sem.innerHTML=opts([y*2-1,y*2],y*2-1);
  const key=Curriculum.path(f.namedItem('branch').value,y,+sem.value);
  $('#term-preview').innerHTML=selectionFields(key);return true;
 }
 function finish(label){
  if(!save())return;
  closeAll();
  Object.assign(ui,{subject:'All',type:'All',starred:false,noteQuery:'',uploader:'',noteScope:'My semester',lab:'All',deck:[],card:0,termAsked:true});
  rememberView();draw();toast(label);
 }
 function submit(f){
  const u=me(),key=Curriculum.path(f.branch,+f.year,+f.semester),doc=Campus.plan(key);
  if(!doc)return toast('Choose a valid year and semester.');
  const picks={},used=new Set();
  for(const c of Curriculum.rows(doc)){
   const value=f['pick_'+c.slot];
   if(!c.pool||!value)continue;
   if(c.pool!=='Open'&&!Curriculum.options[c.pool].some(pair=>Curriculum.label(...pair)===value))return toast('Select an available elective.');
   if(used.has(value.toLowerCase()))return toast('Choose a different course for each elective slot.');
   used.add(value.toLowerCase());picks[c.slot]=value.slice(0,80);
  }
  u.selections??={};u.selections[key]=picks;
  u.term=key;u.year=doc.year;u.branch='B.Tech '+doc.branch;
  finish(title(doc)+' saved');
 }
 function profileFields(u){
  const s=planFor(u);
  return s?`<div class="profile-term"><small>Programme</small><b>${esc(title(s))}</b><small>Use Change semester in Profile to update.</small></div>`:
   field('Branch','branch',u.branch,'required maxlength="45"')+select('Year','year',[1,2,3,4,5,6],u.year);
 }

 function subjects(labFirst=false){
  const list=rows(),practical=x=>['Lab','Project','Qualifying'].includes(x.kind);
  if(labFirst)list.sort((a,b)=>Number(practical(b))-Number(practical(a)));
  return [...new Set([...list.map(r=>r.name),'Other'])];
 }
 const matches=(subject,list=rows())=>list.some(c=>Curriculum.matches(subject,c));
 const scoped=()=>term()&&ui.noteScope!=='All semesters';
 function noteList(){
  const list=rows();
  return scoped()?data.notes.filter(n=>n.term?n.term===term():matches(n.subject,list)):data.notes;
 }
 function resourceFilters(){
  const list=noteList();
  const options=scoped()?subjects():[...new Set([...Campus.subjectsForForm(),...list.map(n=>n.subject)])];
  return `${term()?tabs('noteScope',['My semester','All semesters'],ui.noteScope||'My semester'):''}
    <div class="row wrap filters">${select('Subject','subject',['All',...options],ui.subject)}`;
 }
 function matchNote(n){
  const r=rows().find(c=>Curriculum.matches(n.subject,c));
  const subject=ui.subject==='All'||n.subject===ui.subject||r&&Curriculum.matches(ui.subject,r);
  return subject&&(ui.type==='All'||n.type===ui.type)&&(!ui.starred||me().saved.includes(n.id))&&
   contains([n.subject,n.type,n.title,n.text,n.file?.name,n.url,who(n.author)?.name,r?.code,r?.name,...(Curriculum.aliases[r?.code]||[])].join(' '),ui.noteQuery);
 }
 function eventSubject(){
  return term()?select('Subject (optional)','subject',['',...subjects()],''):'';
 }
 const eventTitle=e=>[e.subject,e.title].filter(Boolean).join(' · ');
 const starterCards=[
  ['CS101','What does a loop invariant describe?','A condition that stays true before and after each iteration.'],
  ['PH101','What does the slope of a position–time graph represent?','Velocity. Its sign gives the direction of motion along that axis.'],
  ['CS102','What is encapsulation?','Bundling data with the methods that operate on it and controlling access to that data.'],
  ['EC101','How does Kirchhoff’s current law apply at a junction?','The total current entering a junction equals the total current leaving it.'],
  ['EC106','How does a flip-flop differ from a logic gate?','A flip-flop stores one bit. A combinational gate depends only on its current inputs.'],
  ['CS104','Why use a foreign key?','It keeps references between tables consistent.'],
  ['CS108','Why split training and test data?','A held-out test set measures how well the model handles unseen examples.'],
  ['CS106','When does binary search take logarithmic time?','When data is sorted and each comparison can discard half the range in constant time.'],
  ['CS109','What is the purpose of a routing table?','It maps destination networks to the next hop or outgoing interface.'],
  ['CS110','What does a DFA transition specify?','One next state for each pair of current state and input symbol.'],
  ['CS111','What is a context switch?','The OS saves one task’s execution state and restores another’s.'],
  ['CS112','What does a lexical analyser produce?','A sequence of tokens such as identifiers, operators and keywords.'],
  ['CS218','What should a project problem statement establish?','The user, the need, the constraints and a measurable goal.'],
  ['CS001','How can you demonstrate your contribution during a training viva?','Describe a task you owned, the decisions you made and evidence of the result.'],
  ['CS219','What makes a project evaluation reproducible?','Document the inputs, environment, procedure, baselines and metrics.'],
  ['CS219','Why record project limitations?','They explain where the results apply and which cases still need investigation.']
 ];
 function cards(){
  const list=rows();
  const built=term()?data.cards.filter(c=>matches(c.subject,list)):data.cards;
  const extra=term()?starterCards.flatMap(([code,q,a],i)=>{
   const c=list.find(r=>r.code===code);
   return c?[{id:'juet-'+i,subject:c.name,q,a}]:[];
  }):[];
  return [...built,...extra,...forTerm(me().cards)];
 }
 // A course gets a personal grade/attendance record on its first edit. Blank
 // grades have no weight, while a grade of 0 counts for every credited course.
 function gradeRows(u=me(),key=term(u),includeHidden=false){
  const saved=forTerm(u.courses,key);
  if(!key)return saved;
  const standard=rows(key,u).map(r=>{
   const choice=choiceName(r,u.selections?.[key]),history=saved.filter(c=>c.slot===r.slot);
   const old=history.find(c=>c.choice===choice);
   return {id:old?.id||`plan_${key}_${r.slot}_${history.length}`,slot:r.slot,term:key,choice,
    name:r.name,code:r.code,kind:r.kind,credits:r.credits??old?.credits??null,
    fixed:r.credits!==null,grade:Curriculum.nonCredit(r.kind)?null:old?.grade??null,
    total:old?.total||0,attended:old?.attended||0,hidden:old?.hidden===true};
  });
  return [...standard,...saved.filter(x=>!x.slot)].filter(x=>includeHidden||!x.hidden);
 }
 function put(row,values){
  const u=me();
  let saved=find(u.courses,row.id);
  if(!saved){
   saved={id:row.id,term:row.term,slot:row.slot,choice:row.choice,name:row.name,
    credits:row.credits,grade:null,total:0,attended:0};
   u.courses.push(saved);
  }
  Object.assign(saved,values);
 }
 function remove(id){
  const row=find(gradeRows(),id);if(!row)return;
  if(row.slot)put(row,{hidden:true});
  else me().courses=me().courses.filter(x=>x.id!==id);
  commit(row.slot?'Hidden from calculations. Restore it below.':'Subject removed');
 }
 function baseline(u){
  const plan=planFor(u);
  if(!plan)return u;
  u.baselines??={};
  return u.baselines[plan.branch]??={priorCredits:0,priorGpa:0};
 }
 const graded=c=>Number.isFinite(c.grade)&&Number.isFinite(c.credits)&&c.credits>0;
 const weight=list=>list.reduce((s,c)=>s+c.grade*c.credits,0);
 function summaryFor(u){
  const plan=planFor(u),base=baseline(u),list=gradeRows(u),active=list.filter(graded),prior=[];
  if(plan){
   for(let sem=1;sem<plan.semester;sem++){
    const key=Curriculum.path(plan.branch,Math.ceil(sem/2),sem);
    prior.push(...gradeRows(u,key).filter(graded));
   }
  }
  const gradedCredits=total(active),autoCredits=total(prior);
  const all=gradedCredits+autoCredits+base.priorCredits;
  const held=list.reduce((s,c)=>s+c.total,0),attended=list.reduce((s,c)=>s+c.attended,0);
  return {gradedCredits,autoCredits,total:held,attended,attendance:percent(attended,held),
   sgpa:gradedCredits?(weight(active)/gradedCredits).toFixed(2):'—',
   cgpa:all?((weight(active)+weight(prior)+base.priorCredits*base.priorGpa)/all).toFixed(2):'—'};
 }
 function baselineNote(){
  const count=summaryFor(me()).autoCredits;
  return term()?`<small>${count} graded credits from earlier semesters of this branch are included automatically. Enter only additional credits and their GPA here. Leave ungraded subjects blank.</small>`:
   '<small>Use zero credits for your first semester. Grade points use a 0–10 scale.</small>';
 }
 function courseRow(c,numeric){
  const muted=Curriculum.nonCredit(c.kind),grade=muted?'disabled':'';
  const name=c.slot?`<div class="registered"><small>${esc([c.code,c.kind].filter(Boolean).join(' · '))}</small><h3>${esc(c.name)}</h3>
   <input type="hidden" name="name" value="${esc(c.name)}"></div>`:field('Subject','name',c.name,'maxlength="80" required');
  return `<div class="panel block course" data-course="${esc(c.id)}">${name}
   ${field('Credits','credits',c.credits??'',`type="number" min="0" step="0.5" max="100" ${c.fixed?'readonly':'placeholder="—"'}`)}
   ${field('Grade','grade',c.grade??'',`type="number" min="0" max="10" step=".01" placeholder="${muted?'N/A':'—'}" ${grade}`)}
   ${field('Attended','attended',c.attended,numeric)}${field('Held','total',c.total,numeric)}
   ${ib('removeCourse',c.id,'trash',c.slot?'Hide '+c.name:'Remove subject')}
   <p class="advice">${percent(c.attended,c.total)} · ${advice(c.attended,c.total)}</p></div>`;
 }
 function courseFields(numeric){
  const list=gradeRows(me(),term(),true);
  return (list.filter(c=>!c.hidden).map(c=>courseRow(c,numeric)).join('')||blank('No subjects yet','Add a subject to start tracking.'))+
   list.filter(c=>c.hidden).map(c=>btn('study','restore:'+c.id,'Restore '+esc(c.name),'secondary')).join('');
 }
 function update(el){
  const box=el.closest('.course');
  if(!box){
   if(!el.validity.valid||!['priorCredits','priorGpa'].includes(el.name))return;
   baseline(me())[el.name]=+el.value;
  }else{
   const row=find(gradeRows(),box.dataset.course),inputs=$$('input',box),msg=$('.advice',box);
   if(!row)return;
   const values=Object.fromEntries(inputs.map(i=>[i.name,i.type==='number'?(i.value===''?null:+i.value):i.value.trim()]));
   const bad=inputs.some(i=>!i.validity.valid)||!values.name||values.attended>values.total;
   msg.classList.toggle('error',bad);
   if(bad){msg.textContent='Use valid numbers and a subject name. Attended cannot exceed held. The last valid values are saved.';return}
   if(row.fixed)values.credits=row.credits;
   if(Curriculum.nonCredit(row.kind))values.grade=null;
   put(row,values);msg.textContent=percent(values.attended,values.total)+' · '+advice(values.attended,values.total);
  }
  save();$('#grade-stats').innerHTML=gradeSummary();
 }

 // Editing a label does not discard the slot identifier, course code or credits.
 function editRow(c={}){
  const slot=c.slot||'custom'+uid();
  return `<fieldset class="term-edit stack tight" data-slot="${esc(slot)}" data-pool="${esc(c.pool||'')}">
   <div class="between">${field('Subject','title',c.name||'','required maxlength="80"')}
    ${ib('study','drop','trash','Remove this row')}</div>
   <div class="term-edit-fields">${field('Code','code',c.code||'','maxlength="18"')}
    ${field('Credits','points',c.credits??'','type="number" min="0" max="100" step="0.5" placeholder="—"')}
    ${select('Type','kind',Curriculum.types,c.kind||'Theory')}</div>${field('Notes / PYQ link (optional)','resourceURL',c.link||'','maxlength="1500" inputmode="url"')}</fieldset>`;
 }
 function editor(doc){
  return ['Add/Edit Subject',form('campus',`<p>${esc(title(doc))}</p>
   <small>Changes apply to this semester for everyone in the branch. Keep credits blank if unknown. Audit, qualifying and value-added rows always count as zero.</small>
   <div class="stack" id="syllabus-fields">${Curriculum.rows(doc).map(editRow).join('')}</div>
   ${btn('study','add',icon('plus',16)+'Add subject','secondary')}`,'Save subjects','subjects:'+doc.key),'wide'];
 }
 function readEditor(el,key){
  const plan=Campus.plan(key);if(!plan)return;
  const {branch,year,semester}=plan;
  const courses=$$('.term-edit',el).map(fieldset=>{
   const get=name=>$(`[name="${name}"]`,fieldset).value.trim();
   const kind=get('kind'),points=get('points');
   return {slot:fieldset.dataset.slot,code:get('code'),name:get('title'),kind,link:SharedLinks.normalise($('[name="resourceURL"]',fieldset)?.value||''),
    pool:kind==='Value added'?'Value':kind==='Elective'&&fieldset.dataset.pool!=='Value'?fieldset.dataset.pool:'',
    credits:Curriculum.nonCredit(kind)?0:points?+points:null};
  });
  if(!courses.length){toast('Keep at least one subject.');return}
  const names=courses.map(c=>c.name);
  if(new Set(names.map(n=>n.toLowerCase())).size!==names.length){toast('Use a different name for each subject.');return}
  return {branch,year,semester,courses,names,version:'creator'};
 }
 function action(id,el){
  if(id==='old'){me().term='legacy';return finish('Earlier records opened')}
  if(id.startsWith('restore:')){
   const c=find(me().courses,id.slice(8));
   if(c&&c.term===term()){c.hidden=false;commit('Subject restored')}
   return;
  }
  if(!live()||me().isCreator!==true)return;
  if(id==='drop')el.closest('.term-edit')?.remove();
  if(id==='add'){
   const fields=$('#syllabus-fields');if(!fields)return;
   fields.insertAdjacentHTML('beforeend',editRow());
   $('[name=title]',fields.lastElementChild).focus();
  }
 }
 return {term,planFor,rows,card,dialog,change,submit,action,welcome,profileFields,subjects,labs,cards,events,eventSubject,eventTitle,
  resourceFilters,noteList,matchNote,baseline,baselineNote,gradeRows,summaryFor,courseFields,update,remove,editor,readEditor};
})();
