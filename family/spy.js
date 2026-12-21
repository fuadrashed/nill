// ===== لعبة «مين الجاسوس» =====
const SPY_CATS={
 'أماكن':['مطعم','مستشفى','مطار','مدرسة','مسجد','حديقة','شاطئ','سوق','بنك','نادي رياضي','ملعب','سينما','فندق','صيدلية','مكتبة','محل حلاقة','محطة بنزين','مخبز','جامعة','حديقة حيوان','مول','استراحة','مخيم بر','بقالة','مغسلة سيارات'],
 'أكلات':['كبسة','مندي','شاورما','برجر','بيتزا','جريش','مطازيز','سمبوسة','فلافل','كنافة','لقيمات','معصوب','سوشي','مكرونة','مقلوبة','حنيني','شكشوكة','فول','تميس','كليجا','بروست','مرقوق','قرصان','هريس','سليق'],
 'مهن':['طبيب','مهندس','معلم','طيار','شرطي','طباخ','محامي','نجار','سباك','كهربائي','ممرض','صحفي','مزارع','مصور','حلاق','خياط','رجل إطفاء','محاسب','مبرمج','سائق','صيدلي','رسام','مذيع','حارس أمن','قبطان سفينة'],
 'حيوانات':['أسد','جمل','صقر','حصان','فيل','زرافة','قطة','كلب','ذئب','ثعلب','أرنب','دلفين','قرش','نمر','غزال','تمساح','بطريق','حمامة','نحلة','ضب','قرد','دب','سلحفاة','ببغاء','خروف'],
 'دول':['السعودية','مصر','الكويت','الإمارات','قطر','عُمان','البحرين','المغرب','تركيا','اليابان','أمريكا','بريطانيا','فرنسا','البرازيل','الأرجنتين','الهند','الصين','روسيا','إسبانيا','إيطاليا','ألمانيا','الأردن','العراق','اليمن','ماليزيا'],
 'أندية':['الهلال','النصر','الاتحاد','الأهلي','الشباب','الاتفاق','التعاون','الفتح','الرائد','الفيحاء','ريال مدريد','برشلونة','ليفربول','مانشستر يونايتد','مانشستر سيتي','تشيلسي','أرسنال','يوفنتوس','ميلان','بايرن ميونخ','باريس سان جيرمان','إنتر ميلان','أتلتيكو مدريد','دورتموند','الزمالك'],
 'أشياء في البيت':['ثلاجة','غسالة','مكيف','تلفزيون','كنب','سرير','مروحة','مكنسة','فرن','ميكرويف','دلة','مبخرة','ستارة','مرآة','ساعة حائط','سجادة','دولاب','مكواة','خلاط','شاحن','ريموت','مخدة','بطانية','طاولة','كرسي']
};
const SPY_ALL='منوعة (كل الفئات)';
let G=null, gmq=null, gTickT=null, gLastPub=0, gLastPres=0;
function spyNew(room){return {mode:'spy',room,phase:'lobby',settings:{cat:SPY_ALL,mins:3,spies:1},players:[],kicked:[],round:0,cat:'',word:'',spyPids:[],endsAt:0,votes:{},accused:null,guessOpts:[],result:null,status:'connecting',used:[]}}
function spySave(){try{localStorage.setItem('famspy_host_'+G.room,JSON.stringify(G));localStorage.setItem('famspy_last_host',G.room)}catch(e){}}
function spyPub(){
  const reveal=G.phase==='result';
  return {mode:'spy',room:G.room,phase:G.phase,settings:G.settings,round:G.round,cat:G.cat,roundPids:G.roundPids||[],
    players:G.players.map(p=>({pid:p.pid,name:p.name,online:p.online,score:p.score||0,spec:!!p.spec})),
    remaining:Math.max(0,G.endsAt-Date.now()),voted:Object.keys(G.votes),
    tally:(G.phase==='guess'||reveal)?spyTally():null,accused:G.accused,
    guessOpts:G.phase==='guess'?G.guessOpts:null,
    spyPids:(G.phase==='guess'||reveal)?G.spyPids:null,
    result:reveal?G.result:null,word:reveal?G.word:null,kicked:G.kicked};
}
function spyPublish(){if(gmq&&gmq.connected){gmq.publish(TOPIC(G.room)+'/state',JSON.stringify({t:'state',s:spyPub(),at:Date.now()}),{qos:1,retain:true});gLastPub=Date.now()}}
function spyCards(){
  if(!gmq||!gmq.connected)return;
  G.players.forEach(p=>{if(!p.key)return;
    const inRound=G.round>0&&!p.spec&&G.roundPids&&G.roundPids.includes(p.pid);
    const card=inRound?{t:'card',round:G.round,cat:G.cat,spy:G.spyPids.includes(p.pid),word:G.spyPids.includes(p.pid)?null:G.word}:{t:'card',round:0};
    gmq.publish(TOPIC(G.room)+'/card/'+p.key,JSON.stringify(card),{qos:1,retain:true});});
}
function spyBroadcast(){spyPublish();spySave();spyRender()}
function spyHostStart(room,fresh){
  G=null;
  if(!fresh){try{const sv=localStorage.getItem('famspy_host_'+room);if(sv)G=JSON.parse(sv)}catch(e){}}
  if(!G)G=spyNew(room);
  if(!G.me)G.me={pid:'h'+rid(),key:rid()};
  G.players.forEach(p=>{p.online=false;p.seen=0});
  history.replaceState(null,'','?spy='+room);
  G.status='connecting';
  gmq=mqConnect();
  gmq.on('connect',()=>{G.status='ok';gmq.subscribe(TOPIC(G.room)+'/up',{qos:1});spyBroadcast();spyCards()});
  gmq.on('reconnect',()=>{G.status='connecting';spyRender()});
  gmq.on('offline',()=>{G.status='bad';spyRender()});
  gmq.on('error',()=>{});
  gmq.on('message',(t,b)=>{let m;try{m=JSON.parse(b.toString())}catch(e){return}spyMsg(m)});
  if(!gTickT)gTickT=setInterval(spyTick,300);
  spyRender();
}
function spyMsg(m){
  if(!m||typeof m!=='object')return;
  const pid=String(m.pid||'').slice(0,20),key=String(m.key||'').slice(0,20);if(!pid||!key)return;
  if(G.kicked.includes(pid))return;
  let p=G.players.find(x=>x.pid===pid);
  if(p&&p.key!==key)return;
  if(m.t==='join'){
    const name=String(m.name||'').trim().slice(0,20);if(!name)return;
    if(p){p.online=true;p.seen=Date.now();if(G.phase==='lobby')p.name=name}
    else{p={pid,key,name,online:true,seen:Date.now(),score:0,spec:G.phase!=='lobby'};G.players.push(p)}
    spyBroadcast();spyCards();return;
  }
  if(!p)return;
  p.seen=Date.now();if(!p.online){p.online=true;spyBroadcast()}
  if(m.t==='vote'&&G.phase==='vote'&&G.roundPids.includes(pid)){
    const tg=String(m.target||'');if(tg===pid||!G.roundPids.includes(tg))return;
    G.votes[pid]=tg;spyBroadcast();
    if(G.roundPids.filter(id=>{const q=G.players.find(x=>x.pid===id);return q&&q.online}).every(id=>G.votes[id]))spyEndVote();
  }
  if(m.t==='guess'&&G.phase==='guess'&&G.spyPids.includes(pid)){spyFinish(String(m.word||'')===G.word)}
}
function spyTick(){
  if(!G)return;const now=Date.now();
  const hp=G.me&&G.players.find(p=>p.pid===G.me.pid);if(hp){hp.seen=now;hp.online=true}
  if(now-gLastPres>2000){gLastPres=now;let ch=false;G.players.forEach(p=>{if(p.online&&now-(p.seen||0)>14000){p.online=false;ch=true}});if(ch)spyBroadcast();else if(now-gLastPub>8000)spyPublish()}
  if(G.phase==='discuss'&&now>=G.endsAt)spyStartVote();
  else if(G.phase==='vote'&&now>=G.endsAt)spyEndVote();
  else if(G.phase==='guess'&&now>=G.endsAt)spyFinish(false);
}
function spySet(k,v){G.settings[k]=k==='cat'?v:Number(v);spyBroadcast()}
function spyStartRound(){
  const ps=G.players.filter(p=>!p.spec&&p.online);
  if(ps.length<3){alert('لازم 3 لاعبين على الأقل');return}
  G.players.forEach(p=>p.spec=false);
  let cat=G.settings.cat;if(cat===SPY_ALL)cat=shuffle(Object.keys(SPY_CATS))[0];
  let pool=SPY_CATS[cat].filter(w=>!G.used.includes(cat+'|'+w));if(!pool.length){G.used=G.used.filter(u=>!u.startsWith(cat+'|'));pool=SPY_CATS[cat].slice()}
  const word=shuffle(pool)[0];G.used.push(cat+'|'+word);
  const n=Math.min(G.settings.spies,ps.length>=7?2:1);
  G.round++;G.cat=cat;G.word=word;G.roundPids=ps.map(p=>p.pid);G.spyPids=shuffle(G.roundPids).slice(0,n);
  G.votes={};G.accused=null;G.result=null;G.guessOpts=[];
  G.phase='discuss';G.endsAt=Date.now()+G.settings.mins*60000;
  spyCards();spyBroadcast();
}
function spyStartVote(){if(G.phase!=='discuss')return;G.phase='vote';G.votes={};G.endsAt=Date.now()+45000;spyBroadcast()}
function spyTally(){const t={};Object.values(G.votes).forEach(v=>t[v]=(t[v]||0)+1);return t}
function spyEndVote(){
  if(G.phase!=='vote')return;
  const t=spyTally();let max=0,top=[];Object.entries(t).forEach(([k,v])=>{if(v>max){max=v;top=[k]}else if(v===max)top.push(k)});
  if(top.length!==1){G.accused=null;G.result={caught:false,tie:true,guessed:null};spyScore();G.phase='result';spyBroadcast();return}
  G.accused=top[0];
  if(G.spyPids.includes(G.accused)){
    G.guessOpts=shuffle([G.word].concat(shuffle(SPY_CATS[G.cat].filter(w=>w!==G.word)).slice(0,5)));
    G.phase='guess';G.endsAt=Date.now()+30000;spyBroadcast();
  }else{G.result={caught:false,tie:false,guessed:null};spyScore();G.phase='result';spyBroadcast()}
}
function spyFinish(guessed){if(G.phase!=='guess')return;G.result={caught:true,tie:false,guessed};spyScore();G.phase='result';spyBroadcast()}
function spyScore(){
  const r=G.result;const spyWins=!r.caught||r.guessed;
  G.players.forEach(p=>{if(!G.roundPids.includes(p.pid))return;
    if(G.spyPids.includes(p.pid)){if(spyWins)p.score=(p.score||0)+2}
    else if(!spyWins)p.score=(p.score||0)+1;});
  if(spyWins)fanfare();else sting(true);
}
function spyNext(){G.phase='lobby';G.round=G.round;G.roundPids=[];G.spyPids=[];G.votes={};G.result=null;spyCards();spyBroadcast()}
function spyKick(pid){if(!confirm('طرد '+(G.players.find(p=>p.pid===pid)||{}).name+'؟'))return;G.players=G.players.filter(p=>p.pid!==pid);G.kicked.push(pid);spyBroadcast()}
function spyResetScores(){if(!confirm('تصفير النقاط؟'))return;G.players.forEach(p=>p.score=0);spyBroadcast()}
function spyName(s,pid){const p=s.players.find(x=>x.pid===pid);return p?p.name:'؟'}
function spyScoreHTML(s,my){
  const ps=s.players.filter(p=>!p.spec).slice().sort((a,b)=>b.score-a.score);
  return `<div class="card"><h3>النقاط</h3>`+ps.map((p,i)=>`<div class="row ${p.pid===my?'me':''}"><span class="rk">${i+1}</span><span class="nm">${p.online?'':'⚫ '}${esc(p.name)}</span><span class="sc">${p.score}</span></div>`).join('')+`</div>`;
}
function spyTimerHTML(s){return `<div class="tnum" id="tnum"></div><div class="tbar"><i id="tbar"></i></div>`}
function spyResultHTML(s,my){
  const r=s.result,spies=(s.spyPids||[]).map(id=>esc(spyName(s,id))).join(' و ');
  const spyWins=!r.caught||r.guessed;
  let why=r.tie?'تعادل في التصويت — الجاسوس نجا 😏':!r.caught?`صوّتوا على ${esc(spyName(s,s.accused))} وهو بريء 😅`:r.guessed?'انكشف… بس خمّن الكلمة صح! 🧠':'انكشف وما عرف الكلمة 🎯';
  const iAmSpy=(s.spyPids||[]).includes(my);
  return `<div class="card center"><div style="font-size:54px">${spyWins?'🕵️':'🎉'}</div>
    <h2>${spyWins?'فاز الجاسوس!':'فاز الفريق!'}</h2><div class="mut">${why}</div>
    <div style="margin-top:12px;font-size:20px">الجاسوس: <b style="color:var(--rd)">${spies}</b></div>
    <div style="margin-top:6px;font-size:20px">الكلمة: <b style="color:var(--gold)">${esc(s.word)}</b> <span class="mut small">(${esc(s.cat)})</span></div>
    ${my?(iAmSpy?(spyWins?'<div class="banner ok">+2 لك 🔥</div>':'<div class="banner no">انكشفت 😅</div>'):(spyWins?'<div class="banner no">ضحك عليكم 😂</div>':'<div class="banner ok">+1 لك ✅</div>')):''}</div>`;
}
function spyTallyHTML(s){const t=s.tally||{};const ps=s.players.filter(p=>t[p.pid]).sort((a,b)=>t[b.pid]-t[a.pid]);
  if(!ps.length)return '';return `<div class="card"><h3>نتيجة التصويت</h3>`+ps.map(p=>`<div class="row"><span class="nm">${esc(p.name)}</span><span class="sc">${t[p.pid]} صوت</span></div>`).join('')+`</div>`}
function spyRender(){
  if(!G)return;const s=spyPub();
  const st=G.status==='ok'?'<span class="pill ok">● متصل · كود '+G.room+'</span>':G.status==='bad'?'<span class="pill bad">انقطع… نعيد المحاولة</span>':'<span class="pill">جاري الاتصال…</span>';
  let h=header(st);TIMER_ON=false;const link=BASE+'?room='+G.room;
  if(G.phase==='lobby'){
    const ps=G.players;
    h+=`<div class="main"><div>
      <div class="card center"><h3>🕵️ مين الجاسوس — أرسل الرابط</h3><div class="big">${G.room}</div><div class="link">${esc(link)}</div>
      <div class="ctrl"><button class="btn sec" id="scpy" onclick="spyCopy()">نسخ الرابط</button><a class="btn sec" style="text-decoration:none;display:block" target="_blank" href="https://wa.me/?text=${encodeURIComponent('🕵️ مين الجاسوس — قروب العائلة\nادخل واكتب اسمك:\n'+link)}">واتساب</a></div></div>
      ${spyMe()?`<div class="card center small">✅ أنت داخل كلاعب باسم <b>${esc((G.players.find(p=>p.pid===G.me.pid)||{}).name)}</b> — بتطلع لك كلمتك هنا</div>`:`<div class="card center"><h3>تبي تلعب معهم؟</h3><div style="display:flex;gap:8px"><input id="shn" maxlength="20" placeholder="اسمك" value="${esc(localStorage.getItem('fam_name')||'')}" onkeydown="if(event.key==='Enter')spyHostJoin()"><button class="btn sm" style="width:auto;white-space:nowrap" onclick="spyHostJoin()">ادخل كلاعب</button></div></div>`}
      <div class="card"><h3>اللاعبين (${ps.length})</h3><div class="chips">${ps.map(p=>`<span class="chip"><span class="dot ${p.online?'':'off'}"></span>${esc(p.name)} <small class="mut">${p.score||0}</small><span class="x" onclick="spyKick('${p.pid}')">✕</span></span>`).join('')||'<span class="mut">بانتظار اللاعبين…</span>'}</div></div>
      <button class="btn gr" onclick="spyStartRound()" ${ps.filter(p=>p.online).length<3?'disabled':''}>🕵️ ابدأ ${G.round?'جولة جديدة':'اللعبة'}</button>
    </div><div><div class="card"><h3>الإعدادات</h3>
      <div class="mut small">الفئة</div><select onchange="spySet('cat',this.value)">${[SPY_ALL].concat(Object.keys(SPY_CATS)).map(c=>`<option ${G.settings.cat===c?'selected':''}>${c}</option>`).join('')}</select>
      <div class="mut small" style="margin-top:10px">وقت النقاش</div><select onchange="spySet('mins',this.value)">${[2,3,5,7].map(v=>`<option value="${v}" ${G.settings.mins==v?'selected':''}>${v} دقائق</option>`).join('')}</select>
      <div class="mut small" style="margin-top:10px">عدد الجواسيس</div><select onchange="spySet('spies',this.value)"><option value="1" ${G.settings.spies==1?'selected':''}>جاسوس واحد</option><option value="2" ${G.settings.spies==2?'selected':''}>جاسوسين (7 لاعبين وأكثر)</option></select>
      <p class="small mut">النقاط: الجاسوس إذا نجا أو خمّن الكلمة +2 · إذا انكشف كل واحد من الفريق +1</p>
      <button class="btn sec sm" onclick="spyResetScores()">تصفير النقاط</button></div>${G.round?spyScoreHTML(s,null):''}</div></div>`;
  }else if(G.phase==='discuss'){
    TIMER_ON=true;TIMER_DEADLINE=G.endsAt;TIMER_TOTAL=G.settings.mins*60000;
    h+=`<div class="card center"><div class="mut">الجولة ${G.round} · الفئة: <b>${esc(G.cat)}</b></div><h2 style="margin-top:8px">🎤 وقت النقاش</h2>
      <p class="mut">كل واحد يقول تلميح عن الكلمة بدون ما يقولها</p>${spyTimerHTML(s)}
      <div class="ctrl"><button class="btn gr" onclick="spyStartVote()">🗳️ ابدأ التصويت الحين</button></div>
</div>${spyScoreHTML(s,spyMe())}`;if(spyMine())h=h.replace('<div class="card center"><div class="mut">الجولة',spyCardHTML(spyMineCard())+'<div class="card center"><div class="mut">الجولة');
  }else if(G.phase==='vote'){
    TIMER_ON=true;TIMER_DEADLINE=G.endsAt;TIMER_TOTAL=45000;
    const vot=G.roundPids.map(id=>G.players.find(p=>p.pid===id)).filter(Boolean);
    h+=`<div class="card center"><h2>🗳️ التصويت</h2>${spyTimerHTML(s)}<p class="mut">صوّت ${Object.keys(G.votes).length} من ${vot.length}</p>
      <div class="chips" style="justify-content:center">${vot.map(p=>`<span class="chip">${G.votes[p.pid]?'✅':'⏳'} ${esc(p.name)}</span>`).join('')}</div>
      <div class="ctrl"><button class="btn sec" onclick="spyEndVote()">إنهاء التصويت</button></div></div>`;
    if(spyMine())h+=G.votes[G.me.pid]?`<div class="card center">✅ صوّتك وصل على <b>${esc(spyName(s,G.votes[G.me.pid]))}</b></div>`:`<div class="card center"><h2>🗳️ صوّت أنت: مين الجاسوس؟</h2><div class="opts">${vot.filter(p=>p.pid!==G.me.pid).map(p=>`<button class="opt can" onclick="spyHostVote('${p.pid}')">${esc(p.name)}</button>`).join('')}</div></div>`;
  }else if(G.phase==='guess'){
    TIMER_ON=true;TIMER_DEADLINE=G.endsAt;TIMER_TOTAL=30000;
    h+=`<div class="card center"><h2>🎯 انكشف الجاسوس!</h2><div style="font-size:22px;color:var(--rd)">${esc(spyName(s,G.accused))}</div>
      <p class="mut">عنده فرصة أخيرة يخمّن الكلمة…</p>${spyTimerHTML(s)}</div>${spyTallyHTML(s)}`;
    if(spyMine()&&G.accused===G.me.pid&&G.spyPids.includes(G.me.pid))h+=`<div class="card center"><h2 style="color:#fecaca">انكشفت! 😬 وش الكلمة؟</h2><div class="opts">${G.guessOpts.map((w,i)=>`<button class="opt can" onclick="spyHostGuess(${i})">${esc(w)}</button>`).join('')}</div></div>`;
  }else if(G.phase==='result'){
    h+=spyResultHTML(s,spyMine()?G.me.pid:null)+spyTallyHTML(s)+`<div class="ctrl"><button class="btn gr" onclick="spyNext()">➡ الجولة التالية</button></div>`+spyScoreHTML(s,spyMe());
  }
  if(G.phase!=='lobby')h+=`<div class="ctrl"><button class="btn sec sm" onclick="goHome()">🏠 الواجهة الرئيسية</button></div>`;
  else h+=`<div class="ctrl"><button class="btn sec sm" onclick="location.href=BASE">🏠 الواجهة الرئيسية</button></div>`;
  $app.innerHTML=h;
}
// ---- player side ----
let CARD=null,spyVoted=null,spyVoteRound=-1;
function spyPlayerHTML(){
  const s=S,my=me.pid;const inRound=CARD&&CARD.round===s.round&&s.round>0;
  if(spyVoteRound!==s.round){spyVoted=null;spyVoteRound=s.round}
  if(s.phase==='lobby'){
    return `<div class="card center"><div style="font-size:48px">🕵️</div><h2>مين الجاسوس؟</h2><p class="mut">هلا ${esc(me.name)} — انتظر المضيف يبدأ الجولة</p></div>
      <div class="card"><h3>اللي دخلوا (${s.players.length})</h3><div class="chips">${s.players.map(p=>`<span class="chip"><span class="dot ${p.online?'':'off'}"></span>${esc(p.name)}${p.pid===my?' (أنت)':''}</span>`).join('')}</div></div>
      <div class="card small mut">كل واحد توصله كلمة سرية إلا الجاسوس. تكلموا على المايك بتلميحات بدون ما تقولون الكلمة، وبعدها صوّتوا مين الجاسوس.</div>`+(s.round?spyScoreHTML(s,my):'');
  }
  if(!inRound&&s.phase!=='result')return `<div class="card center"><h2>الجولة شغالة 👀</h2><p class="mut">بتدخل معهم الجولة الجاية</p></div>`;
  if(s.phase==='discuss'){
    TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=s.settings.mins*60000;
    const card=CARD.spy?`<div class="card center" style="background:rgba(80,10,10,.75);border-color:#ef4444"><div style="font-size:54px">🕵️</div><h2 style="color:#fecaca">أنت الجاسوس!</h2>
      <div>الفئة: <b>${esc(CARD.cat)}</b></div><p class="small" style="color:#fecaca">ما تعرف الكلمة — اسمعهم وجاري الكلام عشان ما تنكشف 😏</p></div>`
      :`<div class="card center"><div class="mut">الفئة: ${esc(CARD.cat)}</div><div class="mut" style="margin-top:8px">كلمتك السرية</div>
      <div style="font-size:42px;font-weight:900;color:var(--gold);margin:6px 0">${esc(CARD.word)}</div><p class="small mut">لا تقولها! قل تلميح يوضح إنك تعرفها، بس لا يكشفها للجاسوس</p></div>`;
    return card+`<div class="card center"><div class="mut">وقت النقاش 🎤</div>${spyTimerHTML(s)}</div>`;
  }
  if(s.phase==='vote'){
    TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=45000;
    const roundP=s.players.filter(p=>p.pid!==my&&(s.roundPids||[]).includes(p.pid));
    if(spyVoted)return `<div class="card center"><h2>✅ صوّتك وصل</h2><p class="mut">صوّت على ${esc(spyName(s,spyVoted))} — انتظر الباقين</p>${spyTimerHTML(s)}</div>`;
    return `<div class="card center"><h2>🗳️ مين الجاسوس؟</h2>${spyTimerHTML(s)}<div class="opts" id="vopts">${roundP.map(p=>`<button class="opt can" data-v="${p.pid}">${esc(p.name)}</button>`).join('')}</div></div>`;
  }
  if(s.phase==='guess'){
    TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=30000;
    const iSpy=(s.spyPids||[]).includes(my);
    if(iSpy&&s.accused===my)return `<div class="card center"><h2 style="color:#fecaca">انكشفت! 😬</h2><p>آخر فرصة: وش الكلمة؟</p>${spyTimerHTML(s)}<div class="opts" id="gopts">${(s.guessOpts||[]).map(w=>`<button class="opt can" data-g="${esc(w)}">${esc(w)}</button>`).join('')}</div></div>`;
    return `<div class="card center"><h2>🎯 انكشف ${esc(spyName(s,s.accused))}!</h2><p class="mut">يحاول يخمّن الكلمة…</p>${spyTimerHTML(s)}</div>`;
  }
  if(s.phase==='result')return spyResultHTML(s,my)+spyTallyHTML(s)+spyScoreHTML(s,my);
  return '';
}
function spyBind(){
  const v=document.getElementById('vopts');if(v)v.addEventListener('click',e=>{const b=e.target.closest('[data-v]');if(!b)return;spyVoted=b.dataset.v;up({t:'vote',target:spyVoted});renderPlayer()});
  const g=document.getElementById('gopts');if(g)g.addEventListener('click',e=>{const b=e.target.closest('[data-g]');if(!b)return;up({t:'guess',word:b.dataset.g});g.querySelectorAll('button').forEach(x=>x.disabled=true)});
}

function spyCopy(){const l=BASE+'?room='+G.room;(navigator.clipboard?navigator.clipboard.writeText(l):Promise.reject()).then(()=>{const b=document.getElementById('scpy');if(b)b.textContent='تم النسخ ✔'}).catch(()=>prompt('انسخ الرابط:',l))}

// ---- host plays too / spectators
function spyMe(){return G&&G.me&&G.players.some(p=>p.pid===G.me.pid)?G.me.pid:null}
function spyMine(){return !!(spyMe()&&G.round>0&&(G.roundPids||[]).includes(G.me.pid))}
function spyMineCard(){const sp=G.spyPids.includes(G.me.pid);return{spy:sp,cat:G.cat,word:sp?null:G.word}}
function spyHostJoin(){const e=document.getElementById('shn'),n=(e&&e.value||'').trim().slice(0,20);if(!n){e&&e.focus();return}localStorage.setItem('fam_name',n);spyMsg({t:'join',name:n,pid:G.me.pid,key:G.me.key})}
function spyHostVote(tg){spyMsg({t:'vote',target:tg,pid:G.me.pid,key:G.me.key})}
function spyHostGuess(i){spyMsg({t:'guess',word:G.guessOpts[i],pid:G.me.pid,key:G.me.key})}
function spyCardHTML(c){return c.spy?`<div class="card center" style="background:rgba(80,10,10,.75);border-color:#ef4444"><div style="font-size:54px">🕵️</div><h2 style="color:#fecaca">أنت الجاسوس!</h2><div>الفئة: <b>${esc(c.cat)}</b></div><p class="small" style="color:#fecaca">ما تعرف الكلمة — اسمعهم وجاري الكلام عشان ما تنكشف 😏</p></div>`
  :`<div class="card center"><div class="mut">الفئة: ${esc(c.cat)}</div><div class="mut" style="margin-top:8px">كلمتك السرية</div><div style="font-size:42px;font-weight:900;color:var(--gold);margin:6px 0">${esc(c.word)}</div><p class="small mut">لا تقولها! قل تلميح يوضح إنك تعرفها، بس لا يكشفها للجاسوس</p></div>`}
function spySpecHTML(s){let h=`<div class="card center small">👀 أنت تتفرج <button class="btn sec sm" style="margin-top:8px" onclick="doPlay()">🎮 أبي ألعب</button></div>`;TIMER_ON=false;
  if(s.phase==='lobby')h+=`<div class="card center"><div style="font-size:48px">🕵️</div><h2>مين الجاسوس؟</h2><p class="mut">انتظر المضيف يبدأ الجولة</p></div><div class="card"><h3>اللاعبين (${s.players.filter(p=>!p.spec).length})</h3><div class="chips">${s.players.map(p=>`<span class="chip"><span class="dot ${p.online?'':'off'}"></span>${esc(p.name)}</span>`).join('')}</div></div>`+(s.round?spyScoreHTML(s,null):'');
  else if(s.phase==='discuss'){TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=s.settings.mins*60000;h+=`<div class="card center"><div class="mut">الجولة ${s.round} · الفئة: <b>${esc(s.cat)}</b></div><h2>🎤 وقت النقاش</h2><p class="mut">الكلمة سرّية — حاول تعرف مين الجاسوس من كلامهم 😏</p>${spyTimerHTML(s)}</div>`+spyScoreHTML(s,null)}
  else if(s.phase==='vote'){TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=45000;const v=s.players.filter(p=>(s.roundPids||[]).includes(p.pid));h+=`<div class="card center"><h2>🗳️ يصوّتون…</h2>${spyTimerHTML(s)}<div class="chips" style="justify-content:center">${v.map(p=>`<span class="chip">${(s.voted||[]).includes(p.pid)?'✅':'⏳'} ${esc(p.name)}</span>`).join('')}</div></div>`}
  else if(s.phase==='guess'){TIMER_ON=true;TIMER_DEADLINE=s._dl;TIMER_TOTAL=30000;h+=`<div class="card center"><h2>🎯 انكشف ${esc(spyName(s,s.accused))}!</h2><p class="mut">يحاول يخمّن الكلمة…</p>${spyTimerHTML(s)}</div>`+spyTallyHTML(s)}
  else if(s.phase==='result')h+=spyResultHTML(s,null)+spyTallyHTML(s)+spyScoreHTML(s,null);
  return h}
