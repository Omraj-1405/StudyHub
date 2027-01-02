'use strict';
const campus = 'Jaypee University of Engineering & Technology (JUET), Guna';
const services = {
 github:['GitHub','https://github.com/'], linkedin:['LinkedIn','https://www.linkedin.com/'],
 instagram:['Instagram','https://www.instagram.com/'], twitter:['X / Twitter','https://x.com/'],
 portfolio:['Portfolio','https://pages.github.com/'], leetcode:['LeetCode','https://leetcode.com/'],
 codechef:['CodeChef','https://www.codechef.com/']
};
const pages = {
 dashboard:'Dashboard',feed:'Campus Feed',friends:'Friends & Directory',messages:'Messages',discuss:'Discussions',
 vault:'Notes & PYQs Vault',labs:'Lab Submissions & Viva Flashcards',calendar:'Study Calendar',
 grades:'CGPA & 75% Attendance Calculator',lost:'Lost & Found',marketplace:'Marketplace (Buy & Sell)',rides:'Gate & Ride Share',mess:'Annapurna Mess Menu & Live Poll',
 profile:'Profile & Socials (Student ID Card)'
};
const channels=['juet-academics','juet-hostel','juet-placements','juet-mess','juet-coding'];
const categories=['Update','Study Meme','Code Snippet','Event','Question'];
const subjects=['DSA','DBMS','OOP','TOC','OS','Python','Physics','Mathematics','Other'];
const types=['Notes','PYQ','Formula Sheet'];
const kinds=['Exam','Lab','Assignment','Personal'];
const days=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const menu=[
 ["Aloo Paratha, Curd, Tea/Coffee","Rajma Chawal, Jeera Aloo, Roti","Samosa, Chutney, Tea","Mix Veg, Dal Fry, Roti, Gulab Jamun"],
 ["Poha, Jalebi, Sev, Tea","Kadhi Pakora, Bhindi, Rice, Roti","Veg Maggi, Coffee","Paneer Butter Masala, Dal Tadka, Naan"],
 ["Idli Sambhar, Chutney, Tea","Chole, Poori/Roti, Raita, Rice","Bread Pakora, Tea","Malai Kofta, Dal Makhani, Roti"],
 ["Masala Dosa, Chutney, Tea","Dal Palak, Aloo Gobhi, Rice, Roti","Pasta, Tea","Paneer Lababdar, Jeera Rice, Custard"],
 ["Upma, Banana, Sprouts, Tea","Black Chana, Lauki, Rice, Roti","Aloo Tikki Chaat, Tea","Kadai Paneer, Tandoori Roti, Kheer"],
 ["Paneer Paratha, Curd, Tea","Khichdi, Aloo Chokha, Papad","Pav Bhaji, Tea","Shahi Paneer, Veg Pulao, Ice Cream"],
 ["Chole Bhature, Lassi/Tea","Veg Biryani, Raita, Salan","Cookies, Coffee","Seasonal Veg, Dal Tadka, Roti, Rice"]
];
const desserts=['Gulab jamun','Kesar kheer','Butterscotch ice cream'];
const pad=n=>String(n).padStart(2,'0');
function dateKey(d=new Date()){return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`}
function after(days){const d=new Date();d.setDate(d.getDate()+days);return dateKey(d)}
function account(id,name,email=''){
 return {id,name,email,roll:'',branch:'B.Tech CSE',year:2,bio:'',links:{},photo:'',skills:[],karma:0,
  friends:[],saved:[],labs:[],events:[],cards:[],courses:[],priorCredits:0,priorGpa:0,poll:-1,accent:0};
}
function seed(){
 const ago=minutes=>Date.now()-minutes*60000;
 const people=[
 ['om','Om Singh','CSE','DEMO-101',2,'DSA,Web development,C++','B.Tech CSE student at JUET Guna. Building StudyHub Campus OS, grinding DSA, and exploring full-stack engineering.',68],
 ['riya','Riya Sharma','CSE','DEMO-019',2,'DBMS,Python,Machine learning','Usually in the library with coffee and a DBMS notebook.',184],
 ['kabir','Kabir Verma','CSE','DEMO-077',2,'Rust,C++,DSA','Systems programming, Rust and campus photography.',146],
 ['priya','Priya Nair','ECE','DEMO-064',3,'IoT,Arduino,Python','Embedded systems and open hardware.',201],
 ['sneha','Sneha Mehta','CSE','DEMO-011',4,'Interviews,SQL,React','Happy to help with mock interviews and CV reviews.',246],
 ['ananya','Ananya Patel','ME','DEMO-027',3,'CAD,Robotics,Design','Prototyping small robots in the workshop.',122],
 ['dev','Dev Gupta','CSE','DEMO-084',1,'Python,Web development','Learning Python, one small program at a time.',54],
 ['isha','Isha Rao','CSE','DEMO-090',2,'OOP,Java,TOC','I make flashcards and explain automata.',132],
 ['neel','Neel Yadav','CE','DEMO-098',3,'Design,Photography','Looking for the best light around campus.',95]
 ].map(([id,name,branch,roll,year,skills,bio,karma],i)=>({...account(id,name),branch:`B.Tech ${branch}`,roll,year,skills:skills.split(','),bio,karma,portrait:i}));
 const demoLinks={
  "Riya Sharma": {
    "github": "https://github.com/riya-sharma",
    "linkedin": "https://linkedin.com/in/riya-sharma",
    "instagram": "https://instagram.com/riya_cse26",
    "leetcode": "https://leetcode.com/u/riya_ml"
  },
  "Kabir Verma": {
    "github": "https://github.com/kabir-verma",
    "twitter": "https://x.com/kabir_juet",
    "codechef": "https://www.codechef.com/users/kabir_v"
  },
  "Priya Nair": {
    "github": "https://github.com/priya-nair",
    "portfolio": "https://priyanair.dev",
    "leetcode": "https://leetcode.com/u/priya_ece"
  },
  "Sneha Mehta": {
    "github": "https://github.com/sneha-mehta",
    "linkedin": "https://linkedin.com/in/sneha-mehta",
    "leetcode": "https://leetcode.com/u/sneha_algo"
  }
};
 for(const person of people)if(demoLinks[person.name])person.links=demoLinks[person.name];
 const om=people[0];
 Object.assign(om,{email:'om@studyhub.example',friends:['riya','kabir','sneha'],links:{"github":"https://github.com/Omraj-1405","linkedin":"https://linkedin.com/in/omsingh-juet","instagram":"https://instagram.com/omsingh.juet","twitter":"https://x.com/omsingh_codes","portfolio":"https://omsingh.dev","leetcode":"https://leetcode.com/u/omsingh_juet","codechef":"https://www.codechef.com/users/omsingh_juet"},
  priorCredits:42,priorGpa:8.6,
  courses:[['Data Structures',4,9,21,25],['DBMS',4,9,19,24],['Theory of Computation',3,8,18,22],['OOP Lab',2,10,10,11]].map(([name,credits,grade,attended,total],i)=>({id:'s'+i,name,credits,grade,attended,total})),
  labs:[
   ['DSA','Reverse a linked list','C++','Node* reverse(Node* head) {\n  Node* prev = nullptr;\n  while (head) {\n    Node* next = head->next;\n    head->next = prev;\n    prev = head;\n    head = next;\n  }\n  return prev;\n}',false],
   ['DBMS','Aggregate queries and joins','SQL','SELECT course, COUNT(*) AS students\nFROM enrolment\nGROUP BY course\nHAVING COUNT(*) > 10;',false],
   ['OOP','Operator overloading','C++','struct Vec {\n  int x, y;\n  Vec operator+(const Vec& b) const {\n    return {x + b.x, y + b.y};\n  }\n};',false],
   ['Python','Binary search','Python','def find(a, x):\n    lo, hi = 0, len(a) - 1\n    while lo <= hi:\n        mid = (lo + hi) // 2\n        if a[mid] == x: return mid\n        if a[mid] < x: lo = mid + 1\n        else: hi = mid - 1\n    return -1',true]
  ].map(([subject,title,lang,code,done],i)=>({id:'l'+i,subject,title,lang,code,done})),
  events:[
   ['DSA lab submission','Lab',1,'10:00'],['DBMS quiz','Exam',3,'14:00'],['OOP assignment','Assignment',5,'17:30'],['DSA T2','Exam',8,'09:00'],['DBMS T2','Exam',13,'11:00'],['Coffee with Kabir','Personal',2,'16:00']
  ].map(([title,kind,d,time],i)=>({id:'e'+i,title,kind,date:after(d),time}))
 });
 const cards=[
 ['DSA','Why must the array be sorted for binary search?','The comparison at the middle element lets you discard half of a sorted range safely.'],
 ['DBMS','What is a candidate key?','A minimal set of attributes that uniquely identifies each row.'],
 ['OOP','What does a virtual function enable?','Runtime dispatch through a base class pointer or reference.'],
 ['TOC','How does a DFA select its next state?','Each state and input symbol pair has exactly one transition.'],
 ['Physics','Why use a high resistance in a voltmeter?','It draws little current, so it disturbs the measured voltage less.'],
 ['Python','What does a generator return when called?','An iterator that yields values lazily.']
 ].map(([subject,q,a],i)=>({id:'v'+i,subject,q,a}));
 const posts=[
 ['riya',12,'Just finished my DBMS revision notes on normalisation and functional dependencies. Added them to the vault for T2. Good luck, everyone! #DBMS #JUET','Update','',24,6],
 ['kabir',38,'That last bit of sunlight over campus. Worth the walk from the hostel. #JUET','Update','./assets/campus.svg',38,4],
 ['isha',65,'A little trick for tracing binary search. Write down the bounds before each iteration. #DSA\n```python\nwhile lo <= hi:\n    mid = (lo + hi) // 2\n    print(lo, mid, hi)\n    if a[mid] == x: break\n    if a[mid] < x: lo = mid + 1\n    else: hi = mid - 1\n```','Code Snippet','',18,8],
 ['sneha',122,'Pair up for mock placement interviews in the library on Friday at 5. Bring one project you can explain in five minutes. #Placements','Event','',21,3],
 ['dev',180,'Me at 11:59 pm: one last test. Compiler: one last missing semicolon. #OOP','Study Meme','',42,10],
 ['om',320,'Finally got linked list reversal working without an extra array. Drawing the pointers on paper helped. #DSA','Update','',16,3],
 ['priya',640,'Anyone up for a Python and Arduino study session after lunch? #Python','Question','',12,2],
 ['om',1080,'Building a little dashboard to keep labs and attendance in one place. What else would you track? #JUET','Question','',8,1]
 ].map(([author,min,body,tag,image,likes,boosts],i)=>({id:'p'+i,author,time:ago(min),body,tag,image,likes,boosts,hearts:[],shares:[],replies:[]}));
 posts[0].replies=[{id:'reply0',author:'kabir',time:ago(7),body:'The example for 3NF helped. Thanks!'}, {id:'reply1',author:'om',time:ago(4),body:'Saving this for revision.'}];
 const topics=[
 ['What should I revise before the DBMS T2?','I have two evenings left. Is it better to start with **normalisation** or transactions?','Exams','Start with candidate keys, then try one decomposition.','I’ll bring the practice set to the library.'],
 ['Good way to practise automata conversions?','I keep losing a state when converting an NFA to a DFA.','Help','List the reachable subsets in a queue.','Include the empty subset if a transition needs it.'],
 ['Quiet places to study after dinner?','Our floor gets noisy around nine. Where do you get focused work done?','Hostel','We use the common room with headphones.','I’ll join after dinner tomorrow.'],
 ['Packing for the next semester','Which small thing did you wish you had brought on move-in day?','Tips','A laundry bag and a desk organiser.','Also label your charger.'],
 ['How are you preparing for placement season?','Trying to balance interview prep with practicals. Share a routine that works.','Placements','One timed question and one project explanation each day.','Recording myself helped a lot.'],
 ['What belongs in a first internship CV?','I have two small projects and no previous internship.','Careers','Show what you personally built, with a working demo.','A short README helps too.'],
 ['Which dessert for Sunday dinner?','I’m voting for kheer in the Annapurna poll. What is everyone else picking?','Poll','Gulab jamun after a long week.','We may need a tie breaker!'],
 ['Favourite breakfast at Annapurna?','Poha or paratha before the morning lab?','Food','Paratha with curd every time.','Poha is quicker on lab days.'],
 ['How do you debug a cycle in a linked list?','My traversal never ends.\n```cpp\nwhile (p) p = p->next;\n```\nCan I detect this without extra space?','DSA','Use two pointers, moving one and two steps at a time.','Check that fast and fast->next exist before advancing.'],
 ['Best first project for learning vanilla JS?','I want to build something useful without a framework.','Projects','A timetable editor with localStorage is a good start.','Add keyboard shortcuts once editing works.']
 ];
 const threads=topics.map(([title,body,flair,reply,child],i)=>({
  id:'t'+i,author:people[1+i%8].id,time:ago(45+i*54),channel:channels[Math.floor(i/2)],title,body,flair,base:[31,19,17,8,45,22,14,12,39,16][i],votes:{},
  comments:[{id:'c'+i,author:people[1+(i+2)%8].id,body:reply,base:6,votes:{},time:ago(34+i*54),parent:''},
   {id:'n'+i,author:people[1+i%8].id,body:child,base:2,votes:{},time:ago(25+i*54),parent:'c'+i}]
 }));
 const notes=[
 ['DBMS','Notes','Normalisation & functional dependencies','A dependency X → Y means equal X values force equal Y values.\n\n1NF: Store one value per attribute.\n2NF: No non-prime attribute depends on a proper subset of a candidate key.\n3NF: For each non-trivial X → A, X is a superkey or A is prime.\nBCNF: Each non-trivial determinant is a superkey.\n\nExample: In Enrolment(student, course, teacher), if course → teacher, separate Course(course, teacher) from Enrolment(student, course).'],
 ['DSA','PYQ','T2 practice paper · linked lists & trees','Sample paper for practice, not an official exam.\n\n1. Reverse a singly linked list in O(n) time. (5)\n2. Trace merge sort on [7, 2, 9, 1]. (5)\n3. Construct the BST for 8, 3, 10, 1, 6. Give its inorder traversal. (5)'],
 ['OOP','Notes','Virtual functions in C++','Declare a base member virtual. Override it with the same signature in the derived class. Call through a base pointer to dispatch at runtime. Use a virtual destructor when deleting via a base pointer.'],
 ['TOC','Notes','DFA minimisation checklist','Remove unreachable states. Partition into accepting and non-accepting sets. Split groups whose transitions go to different groups for the same symbol. Repeat until stable. Each group is a state of the minimal DFA.'],
 ['Python','PYQ','Python lab practice questions','Sample exercises.\n1. Count words with a dictionary.\n2. Implement recursive binary search.\n3. Merge two lists and retain the first occurrence of each value.'],
 ['Physics','Formula Sheet','Waves & optics','v = fλ\nω = 2πf\nk = 2π/λ\nFor a wave travelling along +x, y = A cos(kx − ωt).\nFor reflected Newton’s rings in air, dark ring Dₙ² = 4nλR.'],
 ['Mathematics','Formula Sheet','Probability essentials','P(A | B) = P(A ∩ B) / P(B), for P(B) > 0.\nP(A ∪ B) = P(A) + P(B) − P(A ∩ B).\nFor independent events P(A ∩ B) = P(A)P(B).']
 ].map(([subject,type,title,text],i)=>({id:'r'+i,subject,type,title,text,url:'',author:people[i+1].id,base:32-i*3,ups:[]}));
 const items=[
 {id:'i1',author:'riya',title:'Casio fx-991EX Calculator',where:'LT-3 Desk 12',info:'Black scientific calculator with a sliding cover.',contact:'DEMO-089',type:'Lost',image:'',time:ago(86),resolved:false},
 {id:'i2',author:'kabir',title:'Blue Steel Water Bottle',where:'Central Library',info:'Describe the stickers on the bottle to collect it.',contact:'DEMO-114',type:'Found',image:'',time:ago(139),resolved:false}
 ];
 people.find(p=>p.id==='dev').isPrivate=true;
 for(const key of om.friends)people.find(p=>p.id===key).friends.push(om.id);
 return {active:'om',people,posts,threads,notes,items,cards,
  requests:[{key:'dev~om',from:'dev',to:'om',status:'pending'}],
  rides:[{key:'auto1',host:'riya',destination:'Guna railway station',seats:2,departure:Date.now()+7200000,note:'Meet at the main gate to split an auto.',status:'Open'}]};
}

// Anchor the clock to a committed Firebase timestamp. Monotonic ticks ignore edits to the phone's date.
const CampusTime=(()=>{
 const day=86400000,offset=19800000;
 let epoch=0,anchor=0;
 const tick=()=>globalThis.performance?.now?.()??Date.now();
 const ms=v=>Number(v?.toMillis?.()??v)||0;
 const now=()=>epoch?epoch+Math.max(0,Math.floor(tick()-anchor)):Date.now();
 const date=t=>new Date(t+offset).toISOString().slice(0,10);
 const short=t=>new Date(t).toLocaleDateString('en-GB',{day:'numeric',month:'short',timeZone:'Asia/Kolkata'});
 function relative(t,at=now()){
  const delta=Math.max(0,at-ms(t)),mins=Math.floor(delta/60000),hours=Math.floor(mins/60);
  if(mins<1)return 'Just now';
  if(hours<1)return mins+' min ago';
  if(hours<24)return hours+' hour'+(hours===1?'':'s')+' ago';
  return date(at-day)===date(ms(t))?'Yesterday':short(ms(t));
 }
 function valid(t,lifetime,at=now()){return ms(t)>0&&ms(t)+lifetime>at}
 function synced(){return !!epoch}
 async function sync(F,db,id){
  const ref=F.doc(db,'timeChecks/'+id);
  const start=tick();
  await F.setDoc(ref,{at:F.serverTimestamp()});
  const mid=tick(),row=await F.getDocFromServer(ref);
  const t=ms(row.data()?.at);
  if(t){epoch=t;anchor=(start+mid)/2}
 }
 function value(d){
  if(!d?.createdAt||typeof d.value!=='string')return d?.value;
  try{return JSON.stringify({...JSON.parse(d.value),time:ms(d.createdAt)})}catch{return d.value}
 }
 return {day,date,ms,now,sync,synced,valid,relative,value};
})();
