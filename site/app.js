// Ray glasses app. The glasses load this file, so changing it here updates the app
// without uploading anything to the glasses.
(()=>{
window.RAY_APP=1; // tells the glasses the app arrived
const BASE=new URL('.',document.currentScript.src).href;
const FILES='http://'+location.hostname+':'+(window.SDPORT||81);

const style=document.createElement('style');
style.textContent=`
@font-face{font-family:Inter;src:url(${BASE}inter.woff2) format('woff2');font-weight:100 900;font-display:swap}
:root{--card:#0d0f13;--line:#20242c;--text:#f5f5f7;--grey:#a1a1a6;--blue:#0a43ff;--sky:#5ac8fa;--deep:linear-gradient(145deg,#0f3bd6 0%,#0a2a94 45%,#061546 100%)}
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
html{background:radial-gradient(min(90vw,900px) 420px at 70% 0,#0a1f5c66,transparent) no-repeat #000;color-scheme:dark}
body{color:var(--text);font:400 16px/1.5 Inter,system-ui,sans-serif;padding:env(safe-area-inset-top) 16px calc(100px + env(safe-area-inset-bottom));max-width:680px;margin:auto}
header{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:16px 0 14px}
h1{font-size:28px;line-height:1.1;font-weight:650;letter-spacing:-.03em}
h2{font-size:19px;line-height:1.25;font-weight:600;letter-spacing:-.02em;margin:30px 0 12px}
#dot{display:inline-block;width:9px;height:9px;border-radius:50%;background:#636366;margin-right:7px}#dot.on{background:#30d158}
#st{font-size:13px;color:var(--grey);text-align:right;font-variant-numeric:tabular-nums}
p{color:var(--grey);font-size:15px;max-width:60ch}
#view{position:relative;margin-inline:auto;background:var(--card);border:1px solid var(--line);border-radius:20px;overflow:hidden}
#view canvas{display:block;width:100%;height:auto}#ov{position:absolute;inset:0;height:100%!important;pointer-events:none}
#view.pick{border-color:var(--sky);box-shadow:0 0 0 2px var(--sky);cursor:crosshair}
#rec{position:absolute;top:12px;left:12px;background:#d92d20;color:#fff;border-radius:99px;padding:3px 11px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
#msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:28px;background:rgba(0,0,0,.72)}
button,select{font:550 16px Inter,system-ui,sans-serif;color:var(--text);background:var(--card);border:1px solid var(--line);border-radius:16px;min-height:48px;padding:0 14px}
button{cursor:pointer;touch-action:manipulation}button:active{filter:brightness(1.25)}button:disabled{opacity:.45}
button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--sky);outline-offset:2px}
.four{display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:64px;gap:10px;margin-top:12px}
.row{display:flex;gap:10px;margin-top:12px}.row>*{flex:1}
.main{background:var(--deep);border-color:#2453e6}
#br::before{content:'';display:inline-block;width:12px;height:12px;border-radius:50%;background:#ff453a;margin-right:9px}
#br.stop{background:#8f1d15;border-color:#d92d20}#br.stop::before{border-radius:2px;background:#fff}
[aria-pressed=true]{background:var(--deep);border-color:#2453e6}
#note{margin-top:12px;min-height:23px}
.set{display:grid;grid-template-columns:104px 1fr 34px;align-items:center;gap:12px;min-height:48px;font-size:15px}
.set output{text-align:right;color:var(--grey);font-variant-numeric:tabular-nums}
.set select{grid-column:2/4;min-height:44px;width:100%;border-radius:12px;font-size:16px}
input[type=range]{width:100%;accent-color:var(--blue)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
.tile{position:relative;aspect-ratio:1;padding:0;overflow:hidden;border-radius:14px;min-height:0;font-size:13px}
.tile img,.tile video{width:100%;height:100%;object-fit:cover;display:block}
.tile span{position:absolute;left:7px;bottom:7px;background:rgba(0,0,0,.72);border-radius:99px;padding:1px 9px}
.ghead{display:flex;justify-content:space-between;align-items:center;margin:4px 0 12px}.ghead h2{margin:0}.ghead button{min-height:44px;border-radius:99px;padding:0 18px}
.choosing{padding-bottom:110px}.choosing .tile{opacity:.6}.choosing .tile[aria-pressed=true]{opacity:1;background:var(--card);border-color:var(--sky);box-shadow:0 0 0 2px var(--sky)}
.choosing .tile[aria-pressed=true]::after{content:'';position:absolute;top:8px;right:8px;width:24px;height:24px;border-radius:50%;background:var(--blue) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M7 12.5l3.500 3.500L17 8.500'/%3E%3C/svg%3E")}
#bar{position:fixed;left:0;right:0;bottom:calc(65px + env(safe-area-inset-bottom));z-index:3;background:rgba(0,0,0,.92);border-top:1px solid var(--line);padding:10px 16px}#bar p{text-align:center;max-width:none;margin-bottom:8px}#bar div{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;max-width:648px;margin:auto}
#odds{position:absolute;left:10px;top:48px;bottom:10px;width:44px;border-radius:12px;overflow:hidden;background:rgba(0,0,0,.72);border:1px solid var(--line)}
#oddsf{position:absolute;left:0;right:0;bottom:0;height:50%;background:var(--blue);transition:height .4s}
#oddst{position:absolute;left:0;right:0;bottom:8px;text-align:center;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
#cmove{font-size:26px;line-height:1.2;font-weight:600;letter-spacing:-.02em;color:var(--text);min-height:32px;margin-top:14px}
@media(prefers-reduced-motion:reduce){#oddsf{transition:none}}
#viewer{position:fixed;inset:0;background:#000;z-index:5;overflow:auto;padding:calc(12px + env(safe-area-inset-top)) 16px calc(20px + env(safe-area-inset-bottom))}
#viewer .in{max-width:680px;margin:auto}
#media{margin-top:12px}#media>*{width:100%;max-height:62vh;object-fit:contain;display:block;border-radius:16px}
nav{position:fixed;left:0;right:0;bottom:0;background:rgba(0,0,0,.86);-webkit-backdrop-filter:blur(16px);backdrop-filter:blur(16px);border-top:1px solid var(--line);padding:8px 16px calc(8px + env(safe-area-inset-bottom));z-index:3}
nav div{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;max-width:648px;margin:auto}
nav button{background:none;border-color:transparent;border-radius:12px;color:var(--grey);font-size:15px;padding:0}
nav button[aria-current=page]{color:#fff;background:var(--blue)}
`;
document.head.append(style);
document.title='Ray glasses';
document.body.removeAttribute('style');
document.body.innerHTML=`
<header><h1 id="title">Live feed</h1><div id="st"><i id="dot"></i><span id="stt">Connecting</span></div></header>
<main>
<div id="view"><canvas id="c" width="800" height="600"></canvas><canvas id="ov" width="800" height="600"></canvas><div id="rec" hidden>0:00</div><div id="odds" role="img" hidden><div id="oddsf"></div><div id="oddst"></div></div><div id="msg">Connecting to the glasses</div></div>
<section id="live">
  <div class="four"><button class="main" id="bp">Take photo</button><button id="br">Record</button><button id="bt" aria-pressed="false">Track objects</button><button id="bl" aria-pressed="false">Listen</button><button id="bm" style="grid-column:1/3">Save the last minute</button></div>
</section>
<section id="colour" hidden>
  <div class="four"><button id="cauto" aria-pressed="false">Auto colour</button><button id="cpick" aria-pressed="false">Tap on white</button><button id="clock" aria-pressed="false">Lock colours</button><button id="chold">Hold for original</button></div><button id="cturn" style="width:100%;margin-top:10px">Rotate the picture</button>
</section>
<p id="note" role="status"></p>
<section id="colour2" hidden>
  <h2 style="margin-top:14px">Fine tune</h2><p>Every change saves by itself, on the glasses and on this phone.</p><div id="looks"></div>
  <button id="creset" style="width:100%;margin-top:10px">Reset all colours</button>
  <h2>Date and time</h2><div class="row" style="margin-top:0"><button id="cstamp" aria-pressed="false">Stamp on photos and clips</button></div>
  <h2>Camera</h2><p id="nocam">These need version 5 or newer on the glasses.</p><div id="sets"></div>
</section>
<section id="gallery" hidden>
  <div class="ghead"><h2>On this phone</h2><button id="gs">Select</button></div><p id="pe">Photos and clips you take with this app open show up here.</p><div class="grid" id="pg"></div>
  <h2>On the glasses</h2><p id="ge">Looking</p><div class="grid" id="gg"></div>
  <button id="more" hidden style="width:100%;margin-top:12px">Show more</button>
</section>
<section id="chess" hidden>
  <p id="cmove" role="status"></p><p id="cstat">Look at a chessboard through the glasses and hear the best move in your headphones.</p>
  <div class="four"><button class="main" id="cgo">Start chess mode</button><button id="csay" disabled>Say it again</button><button id="cside" disabled>Playing White</button><button id="cagain" disabled>Read board again</button></div>
  <p style="margin-top:12px">Keep this page open and your phone unlocked, or the moves stop.</p>
</section>
</main>
<div id="bar" hidden><p id="bt2" role="status"></p><div><button id="ba">Select all</button><button id="bs" class="main">Save</button><button id="bd">Delete</button></div></div>
<div id="viewer" hidden><div class="in"><button id="vx">Close</button><div id="media"></div><p id="vt" role="status" style="margin-top:12px"></p>
  <div class="row"><button class="main" id="vs">Save to Photos</button><button id="vd">Delete</button></div></div></div>
<nav aria-label="Sections"><div><button data-t="live" aria-current="page">Live</button><button data-t="gallery">Gallery</button><button data-t="colour">Colour</button><button data-t="chess">Chess</button></div></nav>`;

const $=i=>document.getElementById(i),c=$('c'),x=c.getContext('2d'),ov=$('ov'),ox=ov.getContext('2d');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const post=u=>fetch(u,{method:'POST'}).catch(()=>{});
const stamp=()=>new Date().toLocaleString('sv').replace(/[: ]/g,'-');
let noteTimer;
function note(t,keep){$('note').textContent=t||'';clearTimeout(noteTimer);if(t&&!keep)noteTimer=setTimeout(()=>$('note').textContent='',6000)}
function say(t){$('msg').hidden=!t;if(t)$('msg').textContent=t}

// ---------- sections ----------
let tab='live';const NAMES={live:'Live feed',gallery:'Gallery',colour:'Colour',chess:'Chess mode'};
function go(t){
  if(!NAMES[t])return;tab=t;
  document.querySelectorAll('nav button').forEach(o=>o.dataset.t==t?o.setAttribute('aria-current','page'):o.removeAttribute('aria-current'));
  for(const k of['live','gallery','colour','chess'])$(k).hidden=k!=t;
  $('colour2').hidden=t!='colour';$('view').hidden=$('note').hidden=t=='gallery';
  $('title').textContent=NAMES[t];scrollTo(0,0);picking(false);
  try{history.replaceState(null,'','#'+t)}catch(e){}
  if(choosing)choose(false);if(t=='gallery')loadGlasses();if(t=='colour')drawSets();
}
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>go(b.dataset.t));

// ---------- sound ----------
let ac=null,dest,ear,playAt=0,heard=0;
function wakeSound(){
  if(!ac){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    ac=new AC();dest=ac.createMediaStreamDestination();ear=ac.createGain();ear.gain.value=0;ear.connect(ac.destination);
  }
  if(ac.state!='running')ac.resume();
  if(!voice&&window.speechSynthesis){voice=new SpeechSynthesisUtterance(' ');speechSynthesis.speak(voice)} // iPhones only talk later if the first words follow a tap
}
let voice=null; // kept here, because Safari forgets a voice nobody holds on to
function speak(t){if(!window.speechSynthesis)return;speechSynthesis.cancel();voice=new SpeechSynthesisUtterance(t);voice.lang='en-GB';speechSynthesis.speak(voice)}
addEventListener('touchend',wakeSound,true);addEventListener('click',wakeSound,true);
function sound(pcm){
  if(!pcm.length)return;heard=Date.now();
  if(!ac||ac.state!='running')return;
  const b=ac.createBuffer(1,pcm.length,16000),d=b.getChannelData(0);
  for(let i=0;i<pcm.length;i++)d[i]=pcm[i]/32768;
  const now=ac.currentTime;if(playAt<now+.02||playAt>now+.8)playAt=now+.12;
  const s=ac.createBufferSource();s.buffer=b;s.connect(dest);s.connect(ear);s.start(playAt);playAt+=b.duration;
}
$('bl').onclick=()=>{
  wakeSound();if(!ac)return note('This browser cannot play the sound.');
  const on=$('bl').getAttribute('aria-pressed')!='true';
  try{if(navigator.audioSession)navigator.audioSession.type=on?'playback':'auto'}catch(e){}
  ear.gain.value=on?1:0;$('bl').setAttribute('aria-pressed',on);
  note(on?(Date.now()-heard<3000?'Playing sound from the glasses. Use headphones to avoid an echo.':'No sound coming from the glasses. They need the new glasses code.'):'');
};

// ---------- phone storage ----------
let db=null;const mem=[];
const dbReady=new Promise(done=>{try{
  const r=indexedDB.open('rayglasses',1);
  r.onupgradeneeded=()=>r.result.createObjectStore('caps',{keyPath:'id'});
  r.onsuccess=()=>{db=r.result;done()};r.onerror=()=>done();
}catch(e){done()}});
const store=(mode,f)=>new Promise((ok,no)=>{const t=db.transaction('caps',mode),r=f(t.objectStore('caps'));t.oncomplete=()=>ok(r&&r.result);t.onerror=t.onabort=()=>no(t.error)});
async function keep(blob,kind,name){
  const item={id:Date.now()+Math.random(),kind,name,type:blob.type.split(';')[0]||(kind=='video'?'video/mp4':'image/jpeg'),buf:await blob.arrayBuffer()};
  await dbReady;
  try{if(!db)throw 0;await store('readwrite',s=>s.put(item))}
  catch(e){mem.push(item);note('Your phone would not store this one, so save it before closing the page.')}
  showPhone();return item;
}
const links=[];
async function showPhone(){
  await dbReady;let all=[...mem];
  try{if(db)all=all.concat(await store('readonly',s=>s.getAll()))}catch(e){}
  all.sort((a,b)=>b.id-a.id);links.splice(0).forEach(u=>URL.revokeObjectURL(u));
  $('pe').hidden=!!all.length;
  $('pg').replaceChildren(...all.map(i=>{
    const raw=i.kind=='moment',u=URL.createObjectURL(new Blob([raw?i.pics[i.pics.length>>1]:i.buf],{type:i.type}));links.push(u);
    const b=document.createElement('button');b.className='tile';
    const m=document.createElement(i.kind=='video'?'video':'img');
    if(i.kind=='video'){m.muted=true;m.playsInline=true;m.preload='metadata';m.src=u+'#t=0.1';b.innerHTML='<span>Clip</span>';b.prepend(m);b.setAttribute('aria-label','Open clip')}
    else{m.src=u;m.alt='';b.append(m);b.setAttribute('aria-label',raw?'Finish saving this clip':'Open photo');if(raw)b.insertAdjacentHTML('beforeend','<span>Tap to finish</span>')}
    b.dataset.k='p'+i.id;b.what={phone:i};b.onclick=()=>tap(b.dataset.k,b.what,()=>raw?openMoment(i):openPhone(i));return b;
  }));
}
async function drop(i){const k=mem.indexOf(i);if(k>=0)mem.splice(k,1);else if(db)await store('readwrite',s=>s.delete(i.id));showPhone()}

// ---------- viewer ----------
let vurl=null,vjob=0;
function openViewer(el,text,save,del){
  $('media').replaceChildren(...(el?[el]:[]));$('vt').textContent=text||'';$('viewer').hidden=false;
  $('vs').hidden=!save;$('vs').onclick=save;$('vd').hidden=!del;$('vd').textContent='Delete';
  let sure=false;$('vd').onclick=()=>{if(!sure){sure=true;$('vd').textContent='Tap again to delete';return}del()};
}
function closeViewer(){vjob++;$('viewer').hidden=true;$('media').replaceChildren();if(vurl)URL.revokeObjectURL(vurl);vurl=null}
$('vx').onclick=closeViewer;
function openPhone(i){
  closeViewer();const blob=new Blob([i.buf],{type:i.type});vurl=URL.createObjectURL(blob);
  const m=document.createElement(i.kind=='video'?'video':'img');m.src=vurl;
  if(i.kind=='video'){m.controls=true;m.playsInline=true}else m.alt='Photo from the glasses';
  openViewer(m,when(i.id),()=>toPhotos([i]),async()=>{await drop(i);closeViewer()});
}
// Safari only lets secure (https) pages save to Photos, so hand the file to our https page.
function toPhotos(items,tell=t=>$('vt').textContent=t){
  const w=window.open(BASE+'save.html');
  if(!w)return tell('Safari blocked the save page. Allow pop-ups and try again.');
  const origin=new URL(BASE).origin;
  const t=setTimeout(()=>{removeEventListener('message',go);tell('The save page did not open. It needs mobile signal.')},20000);
  function go(e){if(e.source!==w||e.origin!==origin||!e.data||!e.data.rayReady)return;
    clearTimeout(t);removeEventListener('message',go);w.postMessage({items:items.map(i=>({name:i.name,type:i.type,buf:i.buf}))},origin)}
  addEventListener('message',go);
}

// ---------- files on the glasses ----------
let files=[],shown=0;
async function loadGlasses(){
  $('ge').hidden=false;$('ge').textContent='Looking';$('gg').replaceChildren();$('more').hidden=true;
  try{
    const r=await fetch(FILES+'/list',{cache:'no-store'});if(!r.ok)throw 0;
    files=(await r.json()).sort((a,b)=>+b.n.slice(3,7)-+a.n.slice(3,7));shown=0;
    $('ge').hidden=!!files.length;
    $('ge').textContent=(info&&info.store=='card')?'Nothing saved yet.':'No photos yet. To record video with your phone in your pocket, the glasses need a microSD card.';
    moreGlasses();
  }catch(e){$('ge').textContent='Could not read the glasses. They need the new glasses code, and must be switched on.'}
}
function moreGlasses(){
  for(const f of files.slice(shown,shown+12)){
    const b=document.createElement('button'),clip=/\.avi$/i.test(f.n);b.className='tile';
    if(clip){b.innerHTML='<span>Clip, '+Math.max(1,Math.round(f.s/1e6))+' MB</span>'}
    else{const m=document.createElement('img');m.loading='lazy';m.alt='';m.src=FILES+'/?f='+f.n;b.append(m)}
    b.setAttribute('aria-label',(clip?'Open clip ':'Open photo ')+f.n);
    b.dataset.k='g'+f.n;b.what={file:f};b.onclick=()=>tap(b.dataset.k,b.what,()=>clip?openClip(f):openShot(f));$('gg').append(b);
  }
  shown+=12;$('more').hidden=shown>=files.length;
}
$('more').onclick=moreGlasses;
async function remove(f){
  const r=await fetch(FILES+'/delete?f='+f.n,{method:'POST'}).catch(()=>null);
  if(r&&r.ok){closeViewer();loadGlasses()}else $('vt').textContent='Could not delete it. Try again.';
}
async function openShot(f){
  closeViewer();const job=vjob;openViewer(null,'Loading');
  try{
    const b=await gradeBlob(await(await fetch(FILES+'/?f='+f.n)).blob(),taken(f));if(job!=vjob)return;
    const item={name:f.n,type:'image/jpeg',buf:await b.arrayBuffer()};vurl=URL.createObjectURL(b);
    const m=new Image();m.src=vurl;m.alt='Photo from the glasses';
    openViewer(m,taken(f)?when(taken(f)):'',()=>toPhotos([item]),()=>remove(f));
  }catch(e){$('vt').textContent='Could not load it. Are the glasses still on?'}
}
// Clips on the card are .avi, which iPhones cannot play. Copy one over, play it once and record it as a normal video.
function readAvi(buf){
  const v=new DataView(buf),u=new Uint8Array(buf),id=p=>String.fromCharCode(u[p],u[p+1],u[p+2],u[p+3]);
  const fps=v.getUint32(32,true)/1e6,pics=[],snd=[];let p=12;
  while(p+12<=buf.byteLength&&!(id(p)=='LIST'&&id(p+8)=='movi'))p+=8+v.getUint32(p+4,true);
  for(p+=12;p+8<=buf.byteLength;){
    const t=id(p),n=v.getUint32(p+4,true);if(p+8+n>buf.byteLength)break;
    if(t=='00dc')pics.push(new Blob([u.subarray(p+8,p+8+n)],{type:'image/jpeg'}));
    else if(t=='01wb')snd.push(new Int16Array(buf.slice(p+8,p+8+(n&~1))));
    else break;
    p+=8+n+(n&1);
  }
  const total=snd.reduce((a,b)=>a+b.length,0),pcm=new Float32Array(total);let k=0;
  for(const s of snd)for(let i=0;i<s.length;i++)pcm[k++]=s[i]/32768;
  return{step:fps,pics,pcm};
}
const videoType=()=>window.MediaRecorder&&['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
const taken=f=>f.t>1.6e9?f.t*1000:0;
async function convert(f,live,tell,show){ // live() turns false if the person gave up
  if(f.s>2.5e8)throw new Error('big');
  const r=await fetch(FILES+'/?f='+f.n),rd=r.body.getReader(),all=new Uint8Array(f.s);let at=0;
  for(;;){const{done,value}=await rd.read();if(!live()){rd.cancel();return null}if(done)break;all.set(value.subarray(0,f.s-at),at);at+=value.length;tell('Copying '+Math.min(99,Math.round(at*100/f.s))+'%')}
  const a=readAvi(all.buffer),t1=taken(f);if(!a.pics.length)throw new Error('empty');
  a.times=a.pics.map((_,i)=>i*a.step);a.end=a.pics.length*a.step;
  return render(a,t1?t1-a.end*1000:0,f.n.replace(/\.avi$/i,''),live,tell,show);
}
// Plays pictures and sound once and records them as a normal video. a: pics, times (seconds), end, pcm
async function render(a,began,name,live,tell,show){
  const cv=document.createElement('canvas'),g=cv.getContext('2d'),first=await decode(a.pics[0]),tone=fresh(),q=look.turn; // one video keeps one shape
  const paint=(im,i)=>{g.drawImage(turn(grade(im,tone),q),0,0,cv.width,cv.height);stampOn(g,cv.width,cv.height,began&&began+a.times[i]*1000)};
  cv.width=q%2?first.height:first.width;cv.height=q%2?first.width:first.height;paint(first,0);show(cv);tell('Playing it once to turn it into a normal video. Keep this open.');
  const type=videoType(),tracks=cv.captureStream(25).getVideoTracks(),parts=[];let src=null;
  if(ac&&a.pcm.length){
    const b=ac.createBuffer(1,a.pcm.length,16000);b.copyToChannel(a.pcm,0);const d=ac.createMediaStreamDestination();
    src=ac.createBufferSource();src.buffer=b;src.connect(d);tracks.push(...d.stream.getAudioTracks());
  }
  const rec=new MediaRecorder(new MediaStream(tracks),{mimeType:type,videoBitsPerSecond:5e6});
  rec.ondataavailable=e=>e.data.size&&parts.push(e.data);
  const ended=new Promise(ok=>rec.onstop=ok);rec.start(1000);if(src)src.start();
  const t0=performance.now();let was=-1,i=0;
  while(live()){
    const t=(performance.now()-t0)/1000;if(t>=a.end)break;while(i+1<a.pics.length&&a.times[i+1]<=t)i++;
    if(i!=was){was=i;const im=await decode(a.pics[i]);paint(im,i);if(im.close)im.close()}
    await new Promise(requestAnimationFrame);
  }
  if(src)try{src.stop()}catch(e){}
  rec.stop();await ended;if(!live())return null;
  return keep(new Blob(parts,{type}),'video',name+(type=='video/mp4'?'.mp4':'.webm'));
}
const clipError=e=>e.message=='big'?'This clip is too big for the phone. Read the memory card on a computer instead.':'Could not copy this clip. Stay close to the glasses and try again.';
async function openClip(f){
  closeViewer();const job=vjob;wakeSound();openViewer(null,'Copying 0%',null,()=>remove(f));
  try{
    const item=await convert(f,()=>job==vjob,t=>$('vt').textContent=t,cv=>$('media').replaceChildren(cv));
    if(item){openPhone(item);$('vt').textContent='Copied to your phone.'}
  }catch(e){if(job==vjob)$('vt').textContent=clipError(e)}
}

// ---------- choosing several at once ----------
let choosing=false,chosen=new Map(),ready=null,batch=0;
function choose(on){choosing=on;chosen.clear();ready=null;batch++;$('gallery').classList.toggle('choosing',on);$('gs').textContent=on?'Cancel':'Select';$('bar').hidden=!on;marks()}
function marks(){
  for(const t of document.querySelectorAll('#gallery .tile'))t.setAttribute('aria-pressed',choosing&&chosen.has(t.dataset.k));
  if(!choosing)document.querySelectorAll('#gallery .tile').forEach(t=>t.removeAttribute('aria-pressed'));
  const n=chosen.size;$('bs').disabled=$('bd').disabled=!n;$('bs').textContent=ready?'Continue':n?'Save '+n:'Save';$('bd').textContent=n?'Delete '+n:'Delete';
  $('bt2').textContent=ready?'Ready. Tap Continue to save them to Photos.':n?n+' selected':'Tap the ones you want';
}
function tap(k,what,open){if(!choosing)return open();ready=null;chosen.has(k)?chosen.delete(k):chosen.set(k,what);marks()}
$('gs').onclick=()=>choose(!choosing);
$('ba').onclick=()=>{while(shown<files.length)moreGlasses();ready=null;const all=[...document.querySelectorAll('#gallery .tile')],full=all.every(t=>chosen.has(t.dataset.k));chosen.clear();if(!full)all.forEach(t=>chosen.set(t.dataset.k,t.what));marks()};
$('bs').onclick=async()=>{
  if(ready){const go=ready;toPhotos(go,t=>$('bt2').textContent=t);return}
  const list=[...chosen.values()],mine=++batch;
  if(list.every(w=>w.phone&&w.phone.kind!='moment'))return toPhotos(list.map(w=>w.phone),t=>$('bt2').textContent=t);
  wakeSound();$('bs').disabled=$('bd').disabled=$('ba').disabled=true;const out=[];let lost=0,i=0;
  for(const w of list){
    i++;const tell=t=>{if(mine==batch)$('bt2').textContent=i+' of '+list.length+': '+t};
    try{
      if(w.phone&&w.phone.kind=='moment'){const v=await finish(w.phone,()=>mine==batch,tell,()=>{});if(v)out.push(v);else if(mine==batch)lost++}
      else if(w.phone)out.push(w.phone);
      else if(/\.avi$/i.test(w.file.n)){const v=await convert(w.file,()=>mine==batch,tell,()=>{});if(v)out.push(v)}
      else{tell('Copying');const b=await gradeBlob(await(await fetch(FILES+'/?f='+w.file.n)).blob(),taken(w.file));out.push({name:w.file.n,type:'image/jpeg',buf:await b.arrayBuffer()})}
    }catch(e){lost++}
    if(mine!=batch){$('ba').disabled=false;return}
  }
  $('ba').disabled=false;ready=out.length?out:null;marks();if(lost)$('bt2').textContent=(out.length?'Ready, but ':'')+lost+' could not be copied. '+(out.length?'Tap Continue to save the rest.':'Stay close to the glasses and try again.');
};
let sureDelete=0;
$('bd').onclick=async()=>{
  if(Date.now()-sureDelete>4000){sureDelete=Date.now();$('bd').textContent='Tap again';return}
  sureDelete=0;const list=[...chosen.values()];$('bd').disabled=true;
  for(const w of list){if(w.phone)await drop(w.phone);else await fetch(FILES+'/delete?f='+w.file.n,{method:'POST'}).catch(()=>{})}
  choose(false);loadGlasses();
};

// ---------- taking photos and clips ----------
let mr=null,rec=false,t0=0;
$('bp').onclick=()=>post('/cmd?do=photo');
$('br').onclick=()=>post('/cmd?do=record');
function startClip(){
  const type=videoType();if(!type||!c.captureStream)return note('This browser cannot record. The glasses still record if they have a card.');
  try{
    const parts=[],tr=c.captureStream(20).getVideoTracks();
    if(ac&&ac.state=='running')tr.push(...dest.stream.getAudioTracks().map(t=>t.clone()));
    else note('Tap the screen once before recording to get sound.');
    mr=new MediaRecorder(new MediaStream(tr),{mimeType:type,videoBitsPerSecond:5e6});
    mr.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    mr.onstop=()=>{if(parts.length){keep(new Blob(parts,{type}),'video','clip-'+stamp()+(type=='video/mp4'?'.mp4':'.webm'));note('Clip saved in Gallery.')}};
    mr.start(1000);
  }catch(e){mr=null;note('Could not start recording on this phone.')}
}
function setRec(on){
  if(on==rec)return;rec=on;$('rec').hidden=!on;$('br').classList.toggle('stop',on);$('br').textContent=on?'Stop':'Record';
  if(on){t0=Date.now();startClip()}else{if(mr&&mr.state!='inactive')mr.stop();mr=null}
}
// ---------- save what just happened ----------
// The last minute of pictures and sound always sits in the phone's memory, ready to keep.
const KEEP=60000,KEEP_BYTES=9e7;let recent=[],recentBytes=0,saving=false;
function remember(pic,pcm){
  recent.push({t:performance.now(),pic,pcm});recentBytes+=pic.size+(pcm?pcm.byteLength:0);
  while(recent[recent.length-1].t-recent[0].t>KEEP||recentBytes>KEEP_BYTES){const o=recent.shift();recentBytes-=o.pic.size+(o.pcm?o.pcm.byteLength:0)}
}
async function saveMoment(){
  if(saving)return note('Still saving the last one.');
  if(!recent.length){speak('Nothing to save yet');return note('Nothing to save yet.')}
  saving=true;const had=recent,t0=had[0].t,end=(had[had.length-1].t-t0)/1000+.06;recent=[];recentBytes=0; // the next save starts after this one
  const pcm=new Float32Array(Math.ceil(end*16000));let at=0;
  for(const{t,pcm:s}of had)if(s){
    const want=Math.floor((t-t0)*16)-s.length;if(want-at>4800)at=want; // the sound had a gap, so line it up with the picture again
    for(let i=0;i<s.length&&at<pcm.length;i++)pcm[at++]=s[i]/32768;
  }
  try{
    // Kept on the phone as it is first, which is quick, so locking the phone cannot lose it. Then it becomes a normal video.
    const item={id:Date.now()+Math.random(),kind:'moment',name:'moment-'+stamp(),type:'image/jpeg',pics:await Promise.all(had.map(o=>o.pic.arrayBuffer())),times:had.map(o=>(o.t-t0)/1000),end,pcm};
    await dbReady;let safe=true;try{if(!db)throw 0;await store('readwrite',s=>s.put(item))}catch(e){safe=false;mem.push(item)}
    speak('Last '+(end>50?'minute':Math.round(end)+' seconds')+' saved');showPhone();
    const v=await finish(item,()=>!document.hidden,()=>note('Turning it into a video. This takes as long as the clip.',true),()=>{});
    note(v?'Clip saved in Gallery.':safe?'Open Gallery and tap the clip to finish it.':'Your phone is full. Open Gallery and finish the clip before closing this page.');
  }catch(e){speak('It did not save');note('Could not turn it into a video. Open Gallery and tap the clip to try again.')}finally{saving=false}
}
async function finish(m,live,tell,show){
  const v=await render({pics:m.pics.map(b=>new Blob([b],{type:'image/jpeg'})),times:m.times,end:m.end,pcm:m.pcm},m.id-m.end*1000,m.name,live,tell,show);
  if(v)await drop(m);return v;
}
async function openMoment(m){
  closeViewer();if(saving)return note('Still saving the last one.');
  const job=vjob;wakeSound();openViewer(null,'Loading',null,async()=>{await drop(m);closeViewer()});
  try{const v=await finish(m,()=>job==vjob,t=>$('vt').textContent=t,cv=>$('media').replaceChildren(cv));if(v)openPhone(v)}
  catch(e){if(job==vjob)$('vt').textContent='Could not turn it into a video on this phone.'}
}
$('bm').onclick=()=>saveMoment();

// ---------- chess ----------
let chess=null,chessJob=0,sayMove='';
async function chessMode(on){
  const job=++chessJob;if(chess)chess.close();chess=null;sayMove='';
  $('cgo').textContent=on?'Stop chess mode':'Start chess mode';$('cside').disabled=$('cagain').disabled=!on;$('csay').disabled=true;$('odds').hidden=true;$('cmove').textContent='';
  ox.clearRect(0,0,ov.width,ov.height);if(!on)return $('cstat').textContent='Chess mode is off.';
  if($('bt').getAttribute('aria-pressed')=='true')$('bt').click(); // the phone cannot run both at once
  $('cstat').textContent='Loading chess mode.';
  try{
    const{Chess}=await import(BASE+'chess.js');if(job!=chessJob)return;
    chess=new Chess(v=>{
      if(job!=chessJob)return;$('cstat').textContent=v.status;$('cmove').textContent=v.move;
      if(v.mine)$('cside').textContent='Playing '+(v.mine=='white'?'White':'Black');
      $('odds').hidden=v.chance==null;if(v.chance!=null){const p=Math.round(v.chance);$('oddsf').style.height=p+'%';$('oddst').textContent=p+'%';$('odds').setAttribute('aria-label','Your chance of winning: '+p+' percent')}
      if(v.speak){sayMove=v.speak;speak(v.speak)}$('csay').disabled=!sayMove;
    });
    await chess.open();
  }catch(e){console.error(e);if(job==chessJob){await chessMode(false);$('cstat').textContent='Chess mode could not start. Check your signal and try again.'}}
}
$('cgo').onclick=()=>chessMode($('cgo').textContent.startsWith('Start'));
$('csay').onclick=()=>speak(sayMove);
$('cagain').onclick=()=>chess&&chess.again();
$('cside').onclick=()=>chess&&chess.setSide(chess.mine=='white'?'black':'white');

async function grabPhoto(){
  try{const r=await fetch('/photo',{cache:'no-store'});if(r.ok){await keep(await gradeBlob(await r.blob(),Date.now()),'img','photo-'+stamp()+'.jpg');note('Photo saved in Gallery.')}}catch(e){}
}

// ---------- camera settings (kept on the glasses) ----------
const SETS=[['size','Size',['Smooth, 800 x 600','Sharper, 1024 x 768','HD, 1280 x 720 (slower)']],['wb','Light',['Automatic','Sunny','Cloudy','Office','Home']],
  ['ae','Exposure',-5,5],['sh','Sharpness',-3,3],['flip','Upside down',['Normal','Flipped']],['mirror','Mirror',['Normal','Mirrored']],['roll','Last minute',['Only with this app open','Always, on the memory card']]];
let info=null;
const set=(k,v)=>{if(info)info.set[k]=v;return post('/set?k='+k+'&v='+v)};
async function loadInfo(){try{const r=await fetch('/info',{cache:'no-store'});info=r.ok?await r.json():null}catch(e){info=null}return info}
function control([k,label,a,b],get,put){
  const l=document.createElement('label');l.className='set';l.append(label);
  if(Array.isArray(a)){const s=document.createElement('select');a.forEach((t,i)=>s.add(new Option(t,i)));s.value=get(k);s.onchange=()=>put(k,+s.value);l.append(s)}
  else{const i=document.createElement('input'),o=document.createElement('output');i.type='range';i.min=a;i.max=b;i.value=o.value=get(k);i.oninput=()=>{o.value=i.value;put(k,+i.value,true)};i.onchange=()=>put(k,+i.value);l.append(i,o)}
  return l;
}
async function drawSets(){
  drawLooks();await loadInfo();$('nocam').hidden=!!info;if(!info)return $('sets').replaceChildren();
  if(info.set.wb>4)set('wb',0);
  $('sets').replaceChildren(...SETS.filter(([k])=>k in info.set).map(x=>control(x,k=>info.set[k],(k,v,live)=>{if(live)return;if(rec&&k=='size')note('The size changes after this recording.');set(k,v)})));
}

// ---------- colour correction (done on the phone, so clips and photos get it too) ----------
const LOOKS=[['light','Brightness',-50,50],['warm','Warmth',-50,50],['tint','Green, pink',-50,50],['sat','Colour',-50,50],['con','Contrast',-50,50],['edge','Brighter edges',0,100],['noise','Less grain',0,100],['purple','Less purple',0,100]];
const PLAIN={mode:'auto',gain:[1,1,1],warm:0,tint:0,sat:0,light:0,con:0,edge:20,noise:50,purple:0,stamp:1,turn:0};
let look={...PLAIN},raw=false;
try{look={...PLAIN,...JSON.parse(localStorage.getItem('look')||'{}')}}catch(e){}
// Saved on the phone straight away, and on the glasses a moment later. The glasses' copy wins, so it survives
// Safari clearing its data, a new phone, or a flat battery.
let lookTimer=0;
function saveLook(){
  const t=JSON.stringify(look);try{localStorage.setItem('look',t)}catch(e){}
  clearTimeout(lookTimer);lookTimer=setTimeout(()=>{lookTimer=0;fetch('/look',{method:'POST',body:t}).catch(()=>{})},700);
}
async function loadLook(){
  try{const r=await fetch('/look',{cache:'no-store'});if(!r.ok)return;const o=await r.json();
    if(o.mode){look={...PLAIN,...o};scene=fresh();drawLooks();try{localStorage.setItem('look',JSON.stringify(look))}catch(e){}}else saveLook();
  }catch(e){}
}
const gc=document.createElement('canvas'),gl=gc.getContext('webgl',{preserveDrawingBuffer:true,premultipliedAlpha:false,antialias:false});let U=null;
if(gl){
  const sh=(t,q)=>{const o=gl.createShader(t);gl.shaderSource(o,q);gl.compileShader(o);return o},pr=gl.createProgram();
  gl.attachShader(pr,sh(gl.VERTEX_SHADER,'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x+1.,1.-p.y)*.5;gl_Position=vec4(p,0,1);}'));
  gl.attachShader(pr,sh(gl.FRAGMENT_SHADER,`precision highp float;varying vec2 v;uniform sampler2D t,q;uniform vec3 g;uniform vec4 k;uniform vec4 b;uniform vec4 e;uniform float l;
// k: colour, contrast, purple, brighter edges.  b: haze, lift, white point, how much to steady the grain.  e: pixel size, smoothing, shape.  l: how much to take out vertical lines
void main(){
  vec3 o=texture2D(t,v).rgb;
  if(e.z>0.){                                                // smooth grain, but never across an edge
    vec3 s=o;float n=1.;
    for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){
      if(x==0&&y==0)continue;vec3 c=texture2D(t,v+vec2(x,y)*e.xy*1.25).rgb,d=c-o;float w=exp(-dot(d,d)*260.);s+=c*w;n+=w;}
    o=mix(o,s/n,e.z);
  }
  // In the dark the sensor draws faint vertical lines, the same from top to bottom. Measure this column against its
  // neighbours well above and below, leave out anything strong enough to be a real edge, and take the rest away.
  if(l>0.){
    vec3 s=vec3(0.);float n=.001;
    for(int y=-6;y<=6;y++){
      vec2 q=vec2(v.x,v.y+float(y)*13.*e.y);if(q.y<0.||q.y>1.)continue;
      vec3 a=texture2D(t,q).rgb,m=a;for(int x=1;x<=3;x++){vec2 h=vec2(float(x)*2.*e.x,0.);m+=texture2D(t,q+h).rgb+texture2D(t,q-h).rgb;}
      vec3 d=a-m/7.;float w=exp(-dot(d,d)*400.);s+=d*w;n+=w;
    }
    o=max(o-s/n*l*(1.-smoothstep(.35,.6,max(o.r,max(o.g,o.b)))),0.);
  }
  vec3 c=max(pow(o,vec3(2.2))*g-b.x,0.);                     // real light, colour balance, haze
  vec2 p=(v-.5)*vec2(e.w,1.);float r=dot(p,p)/(.25*(e.w*e.w+1.));c*=1.+k.w*r*r; // lenses go dark towards the corners
  float m=max(min(c.r,c.b)-c.g,0.)*k.z;c.r-=m;c.b-=m;        // take out purple, which is mostly infrared
  float top=max(max(c.r,c.g),max(c.b,1e-4)),x=top*b.y,w=b.z*b.y;
  c*=x*(1.+x/(w*w))/(1.+x)/top;                              // one smooth curve for the whole picture: lifts the dark, keeps the bright, no halos
  float y=dot(c,vec3(.2126,.7152,.0722));c=clamp(mix(vec3(y),c,k.x),0.,1.);
  c=pow(c,vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),k.y);
  if(b.w>0.){vec3 f=texture2D(q,vec2(v.x,1.-v.y)).rgb;float d=distance(f,c);c=mix(c,f,b.w*(1.-smoothstep(.05,.16,d)));} // steady parts borrow from the last picture
  gl_FragColor=vec4(c,1.);}`));
  gl.linkProgram(pr);
  if(gl.getProgramParameter(pr,gl.LINK_STATUS)){
    gl.useProgram(pr);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    const l=gl.getAttribLocation(pr,'p');gl.enableVertexAttribArray(l);gl.vertexAttribPointer(l,2,gl.FLOAT,false,0,0);
    for(const u of[1,0]){gl.activeTexture(gl.TEXTURE0+u);gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());for(const q of[gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,q,gl.CLAMP_TO_EDGE);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)}
    gl.uniform1i(gl.getUniformLocation(pr,'q'),1);
    U={};for(const n of['g','k','b','e','l'])U[n]=gl.getUniformLocation(pr,n);
  }
}
const eye=document.createElement('canvas');eye.width=64;eye.height=48;const ex=eye.getContext('2d',{willReadFrequently:true});
const LIN=Float32Array.from({length:256},(_,i)=>Math.pow(i/255,2.2)),fresh=()=>({g:[1,1,1],lo:0,G:1,hi:1,at:-1});let last=null;
// Works out the colour cast of a picture: the brightest parts of a scene should average out to grey.
function study(img,m,ease,fixed){
  ex.drawImage(img,0,0,64,48);const d=ex.getImageData(0,0,64,48).data,s=[0,0,0];let n=0;
  for(let i=0;i<d.length;i+=4){if(Math.max(d[i],d[i+1],d[i+2])>250)continue;for(let j=0;j<3;j++)s[j]+=Math.pow(LIN[d[i+j]],4);n++}
  if(n<300)return;
  const e=s.map(v=>Math.pow(v/n,.25)),mid=Math.max(e[1],1e-3);let g=e.map(v=>Math.min(2.2,Math.max(.45,mid/Math.max(v,1e-3))));
  g=fixed||g.map(v=>Math.pow(v,.9));const y=.2126*g[0]+.7152*g[1]+.0722*g[2];g=g.map(v=>v/y);
  const ys=[];for(let i=0;i<d.length;i+=4)ys.push(.2126*LIN[d[i]]*g[0]+.7152*LIN[d[i+1]]*g[1]+.0722*LIN[d[i+2]]*g[2]);
  ys.sort((a,b)=>a-b);const lo=Math.min(.02,ys[ys.length*.01|0]*.7);
  // How bright is this scene overall? Aim for a normal middle, and note where its brightest parts are.
  let l=0;for(const y of ys)l+=Math.log(Math.max(y-lo,.0015));const mid2=Math.exp(l/ys.length),G=Math.min(9,Math.max(1,.27/mid2)),hi=Math.min(1,Math.max(.16,(ys[ys.length*.99|0]-lo)*1.1));
  const z=m.at<0?1:ease;m.g=m.g.map((v,i)=>v+(g[i]-v)*z);m.lo+=(lo-m.lo)*z;m.G*=Math.pow(G/m.G,z);m.hi+=(hi-m.hi)*z;
}
// Returns the corrected picture, ready to draw. m remembers the light between frames.
function grade(img,m){
  if(!U||raw)return img;
  if(look.mode=='off'&&LOOKS.every(([k])=>k=='edge'||k=='noise'||!look[k]))return img;
  const auto=look.mode!='off',now=performance.now();
  if(look.mode=='lock'&&look.fix){[m.g,m.lo,m.G,m.hi]=[look.fix.g,look.fix.lo,look.fix.G,look.fix.hi]}
  else if(auto&&(m.at<0||now-m.at>250)){study(img,m,.18,look.mode=='set'?look.gain:null);m.at=now}
  const g=(auto?m.g:[1,1,1]).slice(),w=look.warm/100,t=look.tint/100;
  g[0]*=1+w*.7+t*.25;g[2]*=1-w*.7+t*.25;g[1]*=1-t*.5;
  const same=last===m&&gc.width==img.width&&gc.height==img.height;if(gc.width!=img.width||gc.height!=img.height){gc.width=img.width;gc.height=img.height}
  const lift=(auto?m.G:1)*Math.pow(2,look.light/18),white=auto?m.hi:1,grain=look.noise/100*Math.min(1,.25+Math.max(0,lift-1)/4);
  gl.viewport(0,0,gc.width,gc.height);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,img);
  gl.uniform3fv(U.g,g);gl.uniform4f(U.b,auto?m.lo:0,lift,white,m===scene&&same?grain*.85:0);gl.uniform4f(U.e,1/img.width,1/img.height,Math.min(1,grain*1.5),img.width/img.height);
  gl.uniform1f(U.l,look.noise?Math.min(1,Math.max(0,lift-1.3)):0); // only when a dark picture is being brightened
  gl.uniform4f(U.k,1+look.sat/50+(auto?.1:0),look.con/60,look.purple/100,auto?look.edge/100*1.2:0);
  gl.drawArrays(gl.TRIANGLES,0,3);
  if(m===scene&&grain>0){gl.activeTexture(gl.TEXTURE1);gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,gc.width,gc.height,0);gl.activeTexture(gl.TEXTURE0)}
  last=m;return gc;
}
// Turns a picture clockwise in quarters, to match how the camera sits in the glasses. Goes after grade(), because the
// line remover needs the sensor's columns to still be upright.
const tc=document.createElement('canvas'),tx=tc.getContext('2d');
function turn(img,q=look.turn){
  if(!q)return img;const w=img.width,h=img.height,W=q%2?h:w,H=q%2?w:h;
  if(tc.width!=W||tc.height!=H){tc.width=W;tc.height=H}
  tx.setTransform(1,0,0,1,W/2,H/2);tx.rotate(q*Math.PI/2);tx.drawImage(img,-w/2,-h/2);return tc;
}
const two=v=>String(v).padStart(2,'0'),MON='Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
const when=t=>{const d=new Date(t);return d.getDate()+' '+MON[d.getMonth()]+' '+d.getFullYear()+', '+two(d.getHours())+':'+two(d.getMinutes())+':'+two(d.getSeconds())};
function stampOn(g,w,h,t){
  if(!look.stamp||!t)return;const z=Math.round(w/34),q=Math.round(z*.8);
  g.save();g.font='600 '+z+'px Inter,system-ui,sans-serif';g.textAlign='right';g.textBaseline='alphabetic';g.lineJoin='round';g.lineWidth=z/6;g.strokeStyle='rgba(0,0,0,.65)';g.fillStyle='#fff';
  g.strokeText(when(t),w-q,h-q);g.fillText(when(t),w-q,h-q);g.restore();
}
// Writes the capture time inside the photo file too, so Photos files it under the right day.
async function exif(blob,t){
  const b=new Uint8Array(await blob.arrayBuffer());if(!t||b[0]!=255||b[1]!=216)return blob;
  const d=new Date(t),s=d.getFullYear()+':'+two(d.getMonth()+1)+':'+two(d.getDate())+' '+two(d.getHours())+':'+two(d.getMinutes())+':'+two(d.getSeconds())+'\0';
  const x=new Uint8Array(4+6+8+18+38+20),v=new DataView(x.buffer);let o=0;
  const asc=(p,q)=>{for(let i=0;i<q.length;i++)x[p+i]=q.charCodeAt(i)};
  v.setUint16(0,0xFFE1);v.setUint16(2,x.length-2);asc(4,'Exif\0\0');o=10;asc(o,'MM');v.setUint16(o+2,42);v.setUint32(o+4,8);
  const tag=(p,id,type,n,val)=>{v.setUint16(p,id);v.setUint16(p+2,type);v.setUint32(p+4,n);v.setUint32(p+8,val)};
  v.setUint16(o+8,1);tag(o+10,0x8769,4,1,26);v.setUint32(o+22,0);          // points at the block below
  v.setUint16(o+26,1);tag(o+28,0x9003,2,20,44);v.setUint32(o+40,0);asc(o+44,s); // DateTimeOriginal
  return new Blob([b.subarray(0,2),x,b.subarray(2)],{type:'image/jpeg'});
}
async function gradeBlob(blob,t){
  try{
    const i=await decode(blob),cv=document.createElement('canvas'),g=cv.getContext('2d');const p=turn(grade(i,fresh()));cv.width=p.width;cv.height=p.height;g.drawImage(p,0,0);if(i.close)i.close();
    stampOn(g,cv.width,cv.height,t);return await exif(await new Promise(ok=>cv.toBlob(b=>ok(b||blob),'image/jpeg',.93)),t);
  }catch(e){return blob}
}
let scene=fresh(),lastImg=document.createElement('canvas');const lx=lastImg.getContext('2d',{willReadFrequently:true});
function drawLooks(){
  $('cauto').setAttribute('aria-pressed',look.mode=='auto');$('clock').setAttribute('aria-pressed',look.mode=='lock');$('clock').textContent=look.mode=='lock'?'Colours locked':'Lock colours';$('cstamp').setAttribute('aria-pressed',!!look.stamp);
  $('looks').replaceChildren(...LOOKS.map(x=>control(x,k=>look[k],(k,v)=>{look[k]=v;saveLook()})));
}
$('cauto').onclick=()=>{const on=look.mode!='auto';look.mode=on?'auto':'off';scene=fresh();saveLook();drawLooks();picking(false);note(on?'Auto colour is on. It keeps adjusting as the light changes.':'Auto colour is off.')};
let pick=false;
function picking(on){pick=on;$('view').classList.toggle('pick',on);$('cpick').setAttribute('aria-pressed',on)}
$('cpick').onclick=()=>{picking(!pick);note(pick?'Now tap something white or grey in the picture.':'',true)};
$('view').onclick=e=>{
  if(!pick||!lastImg.width)return;const q=c.getBoundingClientRect(),px=Math.round((e.clientX-q.left)/q.width*lastImg.width),py=Math.round((e.clientY-q.top)/q.height*lastImg.height),n=Math.max(6,lastImg.width>>6);
  const d=lx.getImageData(Math.max(0,Math.min(lastImg.width-n,px-(n>>1))),Math.max(0,Math.min(lastImg.height-n,py-(n>>1))),n,n).data,s=[0,0,0];
  for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)s[j]+=LIN[d[i+j]]/(n*n);
  const top=Math.max(...s);if(top>.96)return note('That spot is too bright to measure. Tap a duller white.',true);if(Math.min(...s)<.008)return note('That spot is too dark. Tap something lighter.',true);
  let g=s.map(v=>s[1]/v);const y=.2126*g[0]+.7152*g[1]+.0722*g[2];look.mode='set';look.gain=g.map(v=>Math.min(4,v/y));look.warm=look.tint=0;scene=fresh();
  saveLook();drawLooks();picking(false);note('Matched to that white. Tap Auto colour to go back.');
};
for(const[ev,on]of[['pointerdown',true],['pointerup',false],['pointerleave',false],['pointercancel',false]])$('chold').addEventListener(ev,()=>{raw=on});
$('chold').oncontextmenu=e=>e.preventDefault();
const r3=v=>Math.round(v*1e3)/1e3;
$('clock').onclick=()=>{
  if(look.mode=='lock'){look.mode=look.was||'auto';delete look.fix}
  else{look.was=look.mode;look.mode=='off'&&(look.was='off');look.fix=look.was=='off'?{g:[1,1,1],lo:0,G:1,hi:1}:{g:scene.g.map(r3),lo:Math.round(scene.lo*1e5)/1e5,G:r3(scene.G),hi:r3(scene.hi)};look.mode='lock'}
  scene=fresh();saveLook();drawLooks();picking(false);note(look.mode=='lock'?'Locked. The colours stay exactly like this until you unlock them.':'Unlocked.');
};
$('cstamp').onclick=()=>{look.stamp=look.stamp?0:1;saveLook();drawLooks();note(look.stamp?'The date and time will be printed in the corner.':'No date and time in the picture.')};
$('cturn').onclick=()=>{if(rec)return note('Stop recording first, then rotate.');look.turn=(look.turn+1)%4;lastImg.ok=0;saveLook();note(look.turn?'Turned '+look.turn*90+' degrees. Photos and clips are turned too.':'Back to the normal way up.')};
let sureReset=0;
$('creset').onclick=()=>{
  if(Date.now()-sureReset>4000){sureReset=Date.now();$('creset').textContent='Tap again to reset everything';setTimeout(()=>$('creset').textContent='Reset all colours',4000);return}
  sureReset=0;$('creset').textContent='Reset all colours';look={...PLAIN,gain:[1,1,1],stamp:look.stamp,turn:look.turn};scene=fresh();saveLook();drawLooks();note('Colour is back to automatic.')};
addEventListener('pagehide',()=>{if(lookTimer){clearTimeout(lookTimer);fetch('/look',{method:'POST',body:JSON.stringify(look),keepalive:true}).catch(()=>{})}});
if(!U)$('cauto').disabled=$('cpick').disabled=true;

// ---------- live tracking ----------
let brain=null,brainUp=false,busy=false,tracks=[],nextId=1,seen=0,speed=0,box=null;
const small=document.createElement('canvas');small.width=small.height=416;const sx=small.getContext('2d',{willReadFrequently:true});
const COLOURS=['#7cb8ff','#ffb454','#7ee2a8','#ff8fa3','#d2a8ff','#ffe066'];
$('bt').onclick=()=>{
  const on=$('bt').getAttribute('aria-pressed')!='true';if(on&&chess)chessMode(false);$('bt').setAttribute('aria-pressed',on);
  if(!on){if(brain)brain.terminate();brain=null;brainUp=busy=false;tracks=[];ox.clearRect(0,0,ov.width,ov.height);return note('')}
  note('Loading the tracker. The first time downloads about 14 MB.',true);
  brain=new Worker(URL.createObjectURL(new Blob(['importScripts('+JSON.stringify(BASE+'ai1/worker.js')+')'],{type:'text/javascript'})));
  const stop=()=>{if(brain){brain.terminate();brain=null;brainUp=busy=false;$('bt').setAttribute('aria-pressed',false);note('The tracker could not start. Check your signal and try again.')}};
  brain.onerror=stop;
  brain.onmessage=e=>{
    if(e.data.ready){brainUp=true;return note('Tracking people and everyday objects.')}
    busy=false;if(e.data.error)return brainUp?0:stop();
    seen++;follow(e.data.found);
  };
  brain.postMessage({base:BASE+'ai1/'});
};
function spot(){
  if(!brainUp||busy||(tab!='live'&&tab!='colour'))return;busy=true;
  const k=Math.min(416/c.width,416/c.height);box=k;
  sx.fillStyle='rgb(114,114,114)';sx.fillRect(0,0,416,416);sx.drawImage(c,0,0,c.width*k,c.height*k);
  const px=sx.getImageData(0,0,416,416).data.buffer;brain.postMessage({px},[px]);
}
function follow(found){
  const free=found.map(f=>({...f,x:f.x/box,y:f.y/box,w:f.w/box,h:f.h/box})),score=(a,b)=>{
    const w=Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x),h=Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y),i=w>0&&h>0?w*h:0;return i/(a.w*a.h+b.w*b.h-i)};
  for(const t of tracks){
    let best=null,bs=.2;for(const f of free)if(f.name==t.name&&score(t.to,f)>bs){bs=score(t.to,f);best=f}
    if(best){free.splice(free.indexOf(best),1);t.to=best;t.hits++;t.miss=0}else t.miss++;
  }
  tracks=tracks.filter(t=>t.miss<(t.hits>2?6:1));
  for(const f of free)tracks.push({id:nextId++,name:f.name,to:f,at:{...f},hits:1,miss:0});
}
function drawTracks(){
  ox.clearRect(0,0,ov.width,ov.height);if(chess&&tab=='chess')chess.draw(ox);if(!brainUp)return;
  const s=ov.width/800;ox.lineWidth=3*s;ox.font='600 '+18*s+'px system-ui';ox.textBaseline='top';
  for(const t of tracks){
    if(t.hits<2||t.miss>2)continue;
    for(const k of['x','y','w','h'])t.at[k]+=(t.to[k]-t.at[k])*.5;
    const a=t.at,col=COLOURS[t.id%COLOURS.length],label=t.name+' '+t.id,w=ox.measureText(label).width+12*s,y=Math.max(0,a.y-26*s);
    ox.strokeStyle=ox.fillStyle=col;ox.strokeRect(a.x,a.y,a.w,a.h);ox.fillRect(a.x,y,w,26*s);ox.fillStyle='#0b1014';ox.fillText(label,a.x+6*s,y+4*s);
  }
}

// ---------- live picture ----------
let seq=0,apos=0,photo=-1,moments=-1,pwr=0,n=0,tf=performance.now(),bat=0,drawn=false,old=0;
async function decode(b){
  if(window.createImageBitmap)return createImageBitmap(b);
  const i=new Image(),u=URL.createObjectURL(b);i.src=u;await i.decode();URL.revokeObjectURL(u);return i;
}
function state(h){
  const s=(h||'').split(',').map(Number);if(s.length<7)return;
  seq=s[0];if(photo>=0&&s[2]!=photo&&s[2])grabPhoto();photo=s[2];bat=s[5];if(drawn)setRec(!!s[1]);
  if(s[3]!=pwr){pwr=s[3];const on=$('cgo').textContent.startsWith('Start');if(on)go('chess');chessMode(on)} // PWR pressed on the glasses
  if(s.length>7){if(moments>=0&&s[7]>moments)saveMoment();moments=s[7]} // BOOT held on the glasses
}
setInterval(()=>{
  const now=performance.now(),fps=Math.round(n*1000/(now-tf));speed=Math.round(seen*1000/(now-tf));n=seen=0;tf=now;
  const on=Date.now()-alive<4000;$('dot').classList.toggle('on',on);
  $('stt').textContent=on?'Online, '+fps+' fps'+(brainUp?', tracking '+speed+'/s':'')+(bat>2800&&bat<4500?', '+(bat/1000).toFixed(2)+' V':''):alive?'Offline':'Connecting';
  if(rec){const s=Math.floor((Date.now()-t0)/1000);$('rec').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
},1000);
let alive=0,next=null,drawing=false;
async function show(pic){ // always draws the newest picture and skips any it had no time for
  next=pic;if(drawing)return;drawing=true;
  while(next){
    const p=next;next=null;
    try{
      const i=await decode(p);
      if(pick||!lastImg.ok){const o=turn(i);lastImg.ok=1;if(lastImg.width!=o.width||lastImg.height!=o.height){lastImg.width=o.width;lastImg.height=o.height}lx.drawImage(o,0,0)}
      const fixed=turn(grade(i,scene)),w=fixed.width,h=fixed.height;
      if(c.width!=w||c.height!=h){c.width=ov.width=w;c.height=ov.height=h;tracks=[];$('view').style.maxWidth=w<h?60*w/h+'vh':''} // a tall picture still leaves room for the buttons
      x.drawImage(fixed,0,0);if(chess)chess.frame(fixed);stampOn(x,c.width,c.height,Date.now());if(i.close)i.close();drawn=true;n++;say('');drawTracks();spot();
    }catch(e){}
  }
  drawing=false;
}
const LATIN=new TextDecoder();
async function stream(){ // one long download carrying every picture and all the sound
  const stop=new AbortController();let to=setTimeout(()=>stop.abort(),6000),got=0;
  try{
    const r=await fetch('/stream',{cache:'no-store',signal:stop.signal});
    if(r.status==404){old=1;return true}
    if(r.status!=200){say(await r.text());await sleep(1500);return true}
    const rd=r.body.getReader();let b=new Uint8Array(1<<19),n0=0,n1=0;
    for(;;){
      const{done,value}=await rd.read();if(done)break;
      clearTimeout(to);to=setTimeout(()=>stop.abort(),6000);
      if(n1+value.length>b.length){const keep=n1-n0,c2=keep+value.length>b.length?new Uint8Array((keep+value.length)*2):b;c2.set(b.subarray(n0,n1));b=c2;n1=keep;n0=0}
      b.set(value,n1);n1+=value.length;
      while(n1-n0>=12){
        const v=new DataView(b.buffer,n0,12),p=v.getUint32(0,true),s=v.getUint32(4,true),t=v.getUint32(8,true);
        if(p>6e5||s>64000||t>200)throw new Error('lost place');
        if(n1-n0<12+t+p+s)break;
        const at=n0+12;state(LATIN.decode(b.subarray(at,at+t)));
        const pic=new Blob([b.slice(at+t,at+t+p)],{type:'image/jpeg'}),pcm=s?new Int16Array(b.slice(at+t+p,at+t+p+s).buffer):null;
        show(pic);remember(pic,pcm);if(pcm)sound(pcm);
        n0=at+t+p+s;alive=Date.now();got++;
      }
      if(n0==n1)n0=n1=0;
    }
  }catch(e){}finally{clearTimeout(to);stop.abort()}
  return got>0;
}
async function single(){ // older glasses code: ask for one picture at a time
  const stop=new AbortController(),to=setTimeout(()=>stop.abort(),5000);
  try{
    const r=await fetch(old==2?'/frame?after='+seq:'/av?after='+seq+'&a='+apos,{cache:'no-store',signal:stop.signal});
    if(r.status==404&&old==1){old=2;return true}
    state(r.headers.get('X-State'));
    if(r.status!=200){say(await r.text());await sleep(300);return true}
    alive=Date.now();
    if(old==2)await show(await r.blob());
    else{const b=await r.arrayBuffer(),[len,nx]=r.headers.get('X-Av').split(',').map(Number);apos=nx;sound(new Int16Array(b.slice(len)));await show(new Blob([new Uint8Array(b,0,len)],{type:'image/jpeg'}))}
    return true;
  }catch(e){return false}finally{clearTimeout(to)}
}
(async()=>{let bad=0,was=false;for(;;){
  if(document.hidden){await sleep(300);continue}
  const ok=old?await single():await stream();
  if(ok){bad=0;if(!was){was=true;loadInfo();post('/time?t='+Math.floor(Date.now()/1000))}}
  else{if(++bad>1){say('The glasses are offline. Check they are on and your hotspot is on. This reconnects by itself.');seq=0;was=false}await sleep(700)}
}})();
showPhone();loadInfo();drawLooks();loadLook();if(location.hash)go(location.hash.slice(1));
})();
