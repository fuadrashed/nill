// صوت القروب — مكالمة صوتية بين اللاعبين (WebRTC من جوال لجوال، والإشارات عبر MQTT)
(function(){
  'use strict';
  const BROKER='wss://public.cloud.shiftr.io';
  const ICE=[{urls:['stun:stun.l.google.com:19302','stun:stun1.l.google.com:19302']},{urls:'stun:stun.cloudflare.com:3478'}];
  const MAXP=8;
  const rid=()=>Math.random().toString(36).slice(2,10);
  const esc=s=>String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  function roomKey(){
    const q=new URLSearchParams(location.search);
    const code=q.get('host')||q.get('spy')||q.get('r')||q.get('room');
    if(!code||!/^\d{4,10}$/.test(code))return null;
    const page=(location.pathname.split('/').pop()||'index.html').replace('.html','')||'index';
    return page+'-'+code;
  }
  const V={on:false,id:rid()+rid(),name:'',mic:false,stream:null,track:null,peers:{},mq:null,room:null,topic:'',ac:null,meters:{},open:false,blocked:false};
  window.FamVoice=V;

  // ---------- UI
  const css=`
  #fv-btn{position:fixed;left:10px;bottom:92px;z-index:9999;width:54px;height:54px;border-radius:50%;border:2px solid rgba(255,255,255,.35);background:rgba(15,18,32,.85);color:#fff;font-size:24px;cursor:pointer;box-shadow:0 4px 16px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;-webkit-tap-highlight-color:transparent}
  #fv-btn.on{background:#16a34a;border-color:#86efac}
  #fv-btn.on.mic{background:#dc2626;border-color:#fca5a5}
  #fv-btn .n{position:absolute;top:-4px;right:-4px;background:#f5c542;color:#111;font-size:11px;font-weight:900;border-radius:10px;padding:1px 6px}
  #fv-pan{position:fixed;left:10px;bottom:154px;z-index:9999;width:min(300px,calc(100vw - 20px));background:rgba(12,15,28,.96);border:1px solid rgba(255,255,255,.2);border-radius:16px;padding:12px;color:#fff;direction:rtl;font-family:inherit;box-shadow:0 10px 30px rgba(0,0,0,.5);display:none}
  #fv-pan.show{display:block}
  #fv-pan h4{margin:0 0 8px;font-size:16px}
  #fv-pan .fb{display:block;width:100%;border:0;border-radius:12px;padding:11px;margin-top:7px;font-weight:800;font-size:15px;cursor:pointer;font-family:inherit}
  #fv-pan .g{background:#22c55e;color:#06210f}#fv-pan .r{background:#ef4444;color:#fff}#fv-pan .s{background:rgba(255,255,255,.12);color:#fff}
  #fv-pan input{width:100%;box-sizing:border-box;border-radius:10px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.35);color:#fff;padding:9px;font-size:15px;font-family:inherit;text-align:center}
  #fv-pan .ppl{display:flex;flex-wrap:wrap;gap:5px;margin:6px 0}
  #fv-pan .pp{background:rgba(255,255,255,.1);border-radius:20px;padding:4px 9px;font-size:13px;transition:box-shadow .15s}
  #fv-pan .pp.talk{box-shadow:0 0 0 2px #22c55e;background:rgba(34,197,94,.25)}
  #fv-pan .sm{font-size:12px;opacity:.7;margin-top:6px;line-height:1.5}`;
  function mount(){
    if(document.getElementById('fv-btn'))return;
    const st=document.createElement('style');st.textContent=css;document.head.appendChild(st);
    const b=document.createElement('button');b.id='fv-btn';b.type='button';b.title='صوت القروب';b.innerHTML='🎧';
    b.onclick=()=>{V.open=!V.open;draw()};document.body.appendChild(b);
    const p=document.createElement('div');p.id='fv-pan';document.body.appendChild(p);
    p.addEventListener('click',e=>{const a=e.target.closest('[data-a]');if(!a)return;const k=a.dataset.a;
      if(k==='join')join();else if(k==='leave')leave();else if(k==='mic')toggleMic();else if(k==='close'){V.open=false;draw()}else if(k==='play')unblock()});
    draw();
  }
  function people(){return Object.values(V.peers).filter(p=>p.seen)}
  function draw(){
    const b=document.getElementById('fv-btn'),p=document.getElementById('fv-pan');if(!b||!p)return;
    const ps=people();
    b.className=(V.on?'on':'')+(V.on&&V.mic?' mic':'');
    b.innerHTML=(V.on?(V.mic?'🎙️':'🔈'):'🎧')+(V.on&&ps.length?`<span class="n">${ps.length+1}</span>`:'');
    p.classList.toggle('show',V.open);
    if(!V.open)return;
    let h='<h4>🎧 صوت القروب</h4>';
    if(!V.on){
      h+=`<input id="fv-nm" maxlength="20" placeholder="اسمك" value="${esc(V.name||localStorage.getItem('fam_name')||'')}">
        <button class="fb g" data-a="join">🔊 ادخل الصوت</button>
        <div class="sm">تدخل وتسمع الباقين، والمايك يبقى مقفّل لين تفتحه أنت.</div>`;
    }else{
      h+=`<div class="ppl"><span class="pp" id="fv-me">${V.mic?'🎙️':'🔇'} ${esc(V.name)} (أنت)</span>${ps.map(x=>`<span class="pp" id="fv-p-${x.id}">${x.mic?'🎙️':'🔇'} ${esc(x.name)}${x.state==='ok'?'':' ⏳'}</span>`).join('')}</div>`;
      if(!ps.length)h+='<div class="sm">ما فيه أحد غيرك بالصوت للحين…</div>';
      h+=`<button class="fb ${V.mic?'r':'g'}" data-a="mic">${V.mic?'🔇 اقفل المايك':'🎙️ افتح المايك'}</button>`;
      if(V.mic){h+=`<div class="sm" style="opacity:1;margin-top:8px">مستوى صوتك (تكلم وشوف الشريط يتحرك):</div><div style="height:10px;background:rgba(255,255,255,.12);border-radius:6px;overflow:hidden;margin-top:4px"><i id="fv-lvl" style="display:block;height:100%;width:0;background:#22c55e;transition:width .1s"></i></div>`;
        if((V.devs||[]).length>1)h+=`<div class="sm" style="opacity:1;margin-top:8px">المايك المستخدم:</div><select id="fv-dev" style="width:100%;margin-top:4px;padding:7px;border-radius:9px;background:rgba(0,0,0,.4);color:#fff;border:1px solid rgba(255,255,255,.25);font-family:inherit">${V.devs.map(d=>`<option value="${esc(d.deviceId)}" ${d.deviceId===V.devId?'selected':''}>${esc(d.label||'مايك')}</option>`).join('')}</select>`;
        h+=`<div class="sm" id="fv-silent" style="display:none;color:#fde68a">⚠️ ما يوصل صوت من مايكك — جرّب تختار مايك ثاني من القائمة، أو تأكد إن المايك مو مكتوم في الجهاز.</div>`}
      if(V.blocked)h+='<button class="fb g" data-a="play">🔊 اضغط هنا عشان تسمع</button>';
      h+='<button class="fb s" data-a="leave">🚪 اطلع من الصوت</button>';
      if(V.err)h+=`<div class="sm" style="color:#fca5a5">${esc(V.err)}</div>`;
      if(ps.some(x=>x.state==='bad'))h+='<div class="sm">⏳ إذا واحد ما وصله الصوت، غالباً نت جواله يمنع الاتصال المباشر — يجرب الواي فاي.</div>';
    }
    h+='<button class="fb s" data-a="close" style="padding:7px;font-size:13px">إخفاء</button>';
    if(p._h===h)return;p._h=h;
    const keep=document.getElementById('fv-nm');const kv=keep&&keep.value;
    p.innerHTML=h;
    if(kv!=null){const n=document.getElementById('fv-nm');if(n)n.value=kv}
    const ds=document.getElementById('fv-dev');if(ds)ds.onchange=()=>switchDev(ds.value);
  }

  // ---------- signalling
  function send(to,m){if(V.mq&&V.mq.connected)V.mq.publish(V.topic+(to?'s/'+to:'p'),JSON.stringify(Object.assign({from:V.id,name:V.name,mic:V.mic},m)),{qos:0})}
  function hello(){send(null,{t:'hi'})}
  function onMsg(topic,buf){
    let m;try{m=JSON.parse(buf.toString())}catch(e){return}
    if(!m||!m.from||m.from===V.id||!V.on)return;
    if(m.t==='bye'){drop(m.from);draw();return}
    let p=V.peers[m.from];
    if(!p){if(Object.keys(V.peers).length>=MAXP-1)return;p=V.peers[m.from]={id:m.from,name:'',mic:false,pc:null,seen:0,state:'new'}}
    const changed=p.name!==m.name||p.mic!==m.mic;
    p.name=String(m.name||'').slice(0,20);p.mic=!!m.mic;p.seen=Date.now();
    if(m.t==='hi'){
      if(!p.pc&&V.id<m.from)connect(p,true);
      if(m.reply!==false&&!p.greeted){p.greeted=1;send(null,{t:'hi',reply:false})}
    }else if(m.t==='offer'){
      if(!p.pc)connect(p,false);
      p.pc.setRemoteDescription(m.sdp).then(()=>{const tr=p.pc.getTransceivers()[0];if(tr){tr.direction='sendrecv';p.sender=tr.sender;if(V.track)return tr.sender.replaceTrack(V.track).catch(()=>{})}}).then(()=>p.pc.createAnswer()).then(a=>p.pc.setLocalDescription(a)).then(()=>send(p.id,{t:'answer',sdp:p.pc.localDescription})).then(()=>flushIce(p)).catch(e=>console.warn('voice offer',e));
    }else if(m.t==='answer'){
      if(p.pc&&p.pc.signalingState==='have-local-offer')p.pc.setRemoteDescription(m.sdp).then(()=>flushIce(p)).catch(e=>console.warn('voice answer',e));
    }else if(m.t==='ice'){
      if(!p.pc)return;
      if(p.pc.remoteDescription)p.pc.addIceCandidate(m.c).catch(()=>{});else (p.q=p.q||[]).push(m.c);
    }
    if(changed)draw();
  }
  function flushIce(p){(p.q||[]).forEach(c=>p.pc.addIceCandidate(c).catch(()=>{}));p.q=[]}
  function connect(p,init){
    const pc=new RTCPeerConnection({iceServers:ICE});p.pc=pc;p.state='new';
    if(init){const tr=pc.addTransceiver('audio',{direction:'sendrecv'});p.sender=tr.sender;if(V.track)tr.sender.replaceTrack(V.track).catch(()=>{})}
    pc.onicecandidate=e=>{if(e.candidate)send(p.id,{t:'ice',c:e.candidate})};
    pc.ontrack=e=>{
      const st=e.streams&&e.streams[0]?e.streams[0]:new MediaStream([e.track]);
      if(!p.audio){p.audio=document.createElement('audio');p.audio.autoplay=true;p.audio.setAttribute('playsinline','');p.audio.style.display='none';document.body.appendChild(p.audio)}
      p.audio.srcObject=st;const pr=p.audio.play();if(pr&&pr.catch)pr.catch(()=>{V.blocked=true;draw()});
      meter(p.id,st);
    };
    pc.onconnectionstatechange=()=>{const s=pc.connectionState;p.state=s==='connected'?'ok':(s==='failed'?'bad':p.state);
      if(s==='failed'&&init){try{pc.restartIce();pc.createOffer({iceRestart:true}).then(o=>pc.setLocalDescription(o)).then(()=>send(p.id,{t:'offer',sdp:pc.localDescription}))}catch(e){}}
      draw()};
    if(init)pc.createOffer().then(o=>pc.setLocalDescription(o)).then(()=>send(p.id,{t:'offer',sdp:pc.localDescription})).catch(e=>console.warn('voice',e));
  }
  function drop(id){const p=V.peers[id];if(!p)return;try{p.pc&&p.pc.close()}catch(e){}if(p.audio){p.audio.srcObject=null;p.audio.remove()}delete V.meters[id];delete V.peers[id]}

  // ---------- speaking meters
  function meter(id,stream){
    try{if(!V.ac)return;const src=V.ac.createMediaStreamSource(stream),an=V.ac.createAnalyser();an.fftSize=512;src.connect(an);V.meters[id]={an,buf:new Uint8Array(an.fftSize)}}catch(e){}
  }
  setInterval(()=>{if(!V.on)return;
    if(V.mic&&V.meters.me){const m=V.meters.me;m.an.getByteTimeDomainData(m.buf);let mx=0;for(let i=0;i<m.buf.length;i+=2){const v=Math.abs(m.buf[i]-128);if(v>mx)mx=v}
      V.peak=Math.max(V.peak||0,mx);const b=document.getElementById('fv-lvl');if(b)b.style.width=Math.min(100,mx*2.2)+'%';
      const w=document.getElementById('fv-silent');if(w)w.style.display=(Date.now()-V.micAt>6000&&V.peak<3)?'block':'none'}
    if(!V.open)return;
    for(const id in V.meters){const m=V.meters[id];m.an.getByteTimeDomainData(m.buf);let mx=0;for(let i=0;i<m.buf.length;i+=4){const v=Math.abs(m.buf[i]-128);if(v>mx)mx=v}
      const el=document.getElementById(id==='me'?'fv-me':'fv-p-'+id);if(el)el.classList.toggle('talk',mx>10&&(id!=='me'||V.mic))}},150);

  // ---------- actions
  function ensureMqtt(cb){
    if(window.mqtt)return cb();
    const s=document.createElement('script');s.src='https://cdn.jsdelivr.net/npm/mqtt@5.10.1/dist/mqtt.min.js';s.onload=cb;document.head.appendChild(s);
  }
  function join(){
    const n=document.getElementById('fv-nm');const name=(n&&n.value||'').trim().slice(0,20);
    if(!name){n&&n.focus();return}
    if(!window.RTCPeerConnection){V.err='جهازك أو المتصفح ما يدعم الصوت — جرّب سفاري أو كروم محدّث';draw();return}
    V.room=roomKey();if(!V.room){V.err='افتح اللعبة أول (لازم يكون فيه كود)';draw();return}
    V.name=name;localStorage.setItem('fam_name',name);V.err='';
    try{V.ac=V.ac||new (window.AudioContext||window.webkitAudioContext)();V.ac.resume&&V.ac.resume()}catch(e){}
    V.topic='family-voice-fuad-v1/'+V.room+'/';V.on=true;draw();
    ensureMqtt(()=>{
      V.mq=mqtt.connect(BROKER,{username:'public',password:'public',clientId:'v'+rid()+rid(),clean:true,reconnectPeriod:2000,keepalive:20});
      V.mq.on('connect',()=>{V.mq.subscribe([V.topic+'p',V.topic+'s/'+V.id],{qos:0});hello()});
      V.mq.on('message',onMsg);
    });
    if(!V.hb)V.hb=setInterval(()=>{if(!V.on)return;hello();const now=Date.now();
      for(const id in V.peers)if(now-V.peers[id].seen>15000)drop(id);draw()},4000);
  }
  function leave(){
    if(V.mq&&V.mq.connected)send(null,{t:'bye'});
    for(const id in V.peers)drop(id);
    if(V.stream)V.stream.getTracks().forEach(t=>t.stop());
    V.stream=null;V.track=null;V.mic=false;V.on=false;V.blocked=false;delete V.meters.me;
    setTimeout(()=>{try{V.mq&&V.mq.end(true)}catch(e){}V.mq=null},300);
    draw();
  }
  async function toggleMic(){
    if(V.mic){V.mic=false;if(V.track)V.track.enabled=false;hello();draw();return}
    try{
      if(!V.track){
        V.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
        V.track=V.stream.getAudioTracks()[0];meter('me',V.stream);
        Object.values(V.peers).forEach(p=>{if(p.sender)p.sender.replaceTrack(V.track).catch(()=>{})});
      }
      V.track.enabled=true;V.mic=true;V.err='';V.micAt=Date.now();V.peak=0;listDevs();
    }catch(e){V.err='ما قدرنا نفتح المايك — اسمح للموقع يستخدم المايك من إعدادات المتصفح';}
    hello();draw();
  }
  async function listDevs(){try{const d=await navigator.mediaDevices.enumerateDevices();V.devs=d.filter(x=>x.kind==='audioinput');if(V.track&&V.track.getSettings)V.devId=V.track.getSettings().deviceId;draw()}catch(e){}}
  async function switchDev(id){try{
      const st=await navigator.mediaDevices.getUserMedia({audio:{deviceId:{exact:id},echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
      const t=st.getAudioTracks()[0];if(V.stream)V.stream.getTracks().forEach(x=>x.stop());V.stream=st;V.track=t;V.devId=id;t.enabled=V.mic;
      Object.values(V.peers).forEach(p=>{if(p.sender)p.sender.replaceTrack(t).catch(()=>{})});
      delete V.meters.me;meter('me',st);V.micAt=Date.now();V.peak=0;V.err='';draw();
    }catch(e){V.err='ما قدرنا نشغّل هالمايك — جرّب غيره';draw()}}
  function unblock(){V.blocked=false;try{V.ac&&V.ac.resume()}catch(e){}Object.values(V.peers).forEach(p=>{if(p.audio)p.audio.play().catch(()=>{V.blocked=true})});setTimeout(draw,300);draw()}
  window.addEventListener('pagehide',()=>{if(V.on&&V.mq&&V.mq.connected)send(null,{t:'bye'})});

  // show the button only once a game code is in the URL
  function watch(){const k=roomKey();const b=document.getElementById('fv-btn');
    if(k&&!b)mount();
    if(b){b.style.display=k||V.on?'flex':'none';if(!k&&!V.on){V.open=false;draw()}}
    if(V.on&&k&&V.room&&k!==V.room){leave()}}
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',watch);else watch();
  setInterval(watch,1500);
})();
