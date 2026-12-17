// Ray glasses app. The glasses load this file, so changing it here updates the app
// without uploading anything to the glasses.
(()=>{
window.RAY_APP=1; // tells the glasses the app arrived
const BASE=new URL('.',document.currentScript.src).href;
const FILES='http://'+location.hostname+':'+(window.SDPORT||81);

const style=document.createElement('style');
style.textContent=`
@font-face{font-family:Familjen;src:url(${BASE}familjen.woff2) format('woff2');font-weight:400 700;font-display:swap}
:root{--foil:#d5d9db;--pale:#e9ecec;--board:#171b1a;--grey:#4a5352;--ribbon:#f0a51e;--wire:#c4251c}
*{box-sizing:border-box;margin:0;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
html{background:var(--foil)}
body{background:var(--foil);color:var(--board);font:400 17px/1.45 Familjen,system-ui,sans-serif;padding:env(safe-area-inset-top) 16px calc(96px + env(safe-area-inset-bottom));max-width:680px;margin:auto}
header{display:flex;justify-content:space-between;align-items:baseline;gap:12px;padding:16px 4px 12px}
h1{font-size:30px;line-height:1.1;font-weight:700;letter-spacing:-.02em}
h2{font-size:21px;line-height:1.2;font-weight:700;letter-spacing:-.01em;margin:32px 4px 12px}
#st{font-size:15px;color:var(--grey);text-align:right;font-variant-numeric:tabular-nums}
p{color:var(--grey);font-size:16px;max-width:60ch}
/* the live picture sits in a lens: tight at the brow, round at the cheek */
#view{position:relative;background:var(--board);border:7px solid var(--board);border-radius:26px 26px 64px 64px/26px 26px 72px 72px;overflow:hidden}
#view canvas{display:block;width:100%;height:auto}#ov{position:absolute;inset:0;height:100%!important;pointer-events:none}
#rec{position:absolute;top:12px;left:14px;background:var(--wire);color:#fff;border-radius:99px;padding:3px 12px;font-size:15px;font-weight:700;font-variant-numeric:tabular-nums}
#msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:32px;background:rgba(23,27,26,.78);color:#fff}
button,select{font:600 17px Familjen,system-ui,sans-serif;color:var(--board);background:var(--pale);border:0;border-radius:10px;min-height:48px;padding:0 14px}
button{cursor:pointer}button:active{transform:translateY(1px)}button:disabled{opacity:.45}
button:focus-visible,select:focus-visible,input:focus-visible{outline:3px solid var(--board);outline-offset:3px}
.row{display:flex;gap:10px;margin-top:12px}.row>*{flex:1}
.main{background:var(--ribbon)}
/* capture controls: one board, two keys */
.deck{background:var(--board);border-radius:99px;padding:7px;gap:7px;margin-top:16px}
.deck button{min-height:62px;border-radius:99px;font-size:19px;font-weight:700}
#br{background:none;color:#fff}
#br::before{content:'';display:inline-block;width:14px;height:14px;border-radius:50%;background:#ff5347;margin-right:10px}
#br.stop{background:var(--wire)}#br.stop::before{border-radius:2px;background:#fff}
.chip{background:none;box-shadow:inset 0 0 0 2px var(--grey)}
.chip[aria-pressed=true]{background:var(--board);color:#fff;box-shadow:none}
#note{margin:14px 4px 0;min-height:24px}
.set{display:grid;grid-template-columns:108px 1fr 30px;align-items:center;gap:12px;min-height:50px;padding:0 4px;font-size:17px}
.set output{text-align:right;font-weight:600;font-variant-numeric:tabular-nums}
.set select{grid-column:2/4;min-height:44px;width:100%}
input[type=range]{width:100%;accent-color:var(--board)}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:4px}
.tile{position:relative;aspect-ratio:1;padding:0;overflow:hidden;border-radius:4px;min-height:0;font-size:14px}
.tile img,.tile video{width:100%;height:100%;object-fit:cover;display:block}
.tile span{position:absolute;left:6px;bottom:6px;background:var(--board);color:#fff;border-radius:99px;padding:1px 9px;font-weight:600}
#gallery h2:first-child{margin-top:8px}
#chess p{margin:0 4px}
#board{width:100%;max-width:420px;aspect-ratio:4/3;border:7px solid var(--board);border-radius:26px 26px 64px 64px/26px 26px 72px 72px;background:repeating-conic-gradient(var(--board) 0 25%,var(--pale) 0 50%) 0 0/25% 33.334%;margin-bottom:22px}
#viewer{position:fixed;inset:0;background:var(--board);color:#fff;z-index:5;overflow:auto;padding:calc(12px + env(safe-area-inset-top)) 16px calc(20px + env(safe-area-inset-bottom))}
#viewer .in{max-width:680px;margin:auto}#viewer p{color:#c3c9c8}
#viewer button:not(.main){background:#343b39;color:#fff}#viewer button:focus-visible{outline-color:#fff}
#media{margin-top:12px}#media>*{width:100%;max-height:62vh;object-fit:contain;display:block;background:#000}
nav{position:fixed;left:0;right:0;bottom:0;display:flex;justify-content:center;gap:6px;background:var(--pale);padding:8px 16px calc(8px + env(safe-area-inset-bottom));z-index:3}
nav button{flex:1;max-width:220px;background:none;border-radius:99px;color:var(--grey)}
nav button[aria-current=page]{color:#fff;background:var(--board)}
`;
document.head.append(style);
document.title='Ray glasses';
document.body.removeAttribute('style');
document.body.innerHTML=`
<header><h1 id="title">Live</h1><div id="st">Connecting</div></header>
<main>
<section id="live">
  <div id="view"><canvas id="c" width="800" height="600"></canvas><canvas id="ov" width="800" height="600"></canvas><div id="rec" hidden>0:00</div><div id="msg">Connecting to the glasses</div></div>
  <div class="row deck"><button class="main" id="bp">Take photo</button><button id="br">Record</button></div>
  <div class="row"><button class="chip" id="bt" aria-pressed="false">Track</button><button class="chip" id="bl" aria-pressed="false">Listen</button><button class="chip" id="bs" aria-pressed="false">Picture</button></div>
  <p id="note" role="status"></p>
  <div id="pic" hidden><h2>Picture</h2><div id="sets"></div>
    <div class="row"><button id="fix">Fix colours</button><button id="reset">Reset</button></div>
    <p style="margin-top:10px">Fix colours: point the glasses at plain white paper so it fills the middle of the picture, then tap.</p></div>
</section>
<section id="gallery" hidden>
  <h2>On this phone</h2><p id="pe">Photos and clips you take with this app open show up here.</p><div class="grid" id="pg"></div>
  <h2>On the glasses</h2><p id="ge">Looking</p><div class="grid" id="gg"></div>
  <button id="more" hidden style="width:100%;margin-top:12px">Show more</button>
</section>
<section id="chess" hidden><div id="board"></div><h2 style="margin-top:0">Coming next</h2><p>Look at a chessboard through the glasses and hear the best move in your headphones.</p></section>
</main>
<div id="viewer" hidden><div class="in"><button id="vx">Close</button><div id="media"></div><p id="vt" role="status" style="margin-top:12px"></p>
  <div class="row"><button class="main" id="vs">Save to Photos</button><button id="vd">Delete</button></div></div></div>
<nav aria-label="Sections"><button data-t="live" aria-current="page">Live</button><button data-t="gallery">Gallery</button><button data-t="chess">Chess</button></nav>`;

const $=i=>document.getElementById(i),c=$('c'),x=c.getContext('2d'),ov=$('ov'),ox=ov.getContext('2d');
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const post=u=>fetch(u,{method:'POST'}).catch(()=>{});
const stamp=()=>new Date().toLocaleString('sv').replace(/[: ]/g,'-');
let noteTimer;
function note(t,keep){$('note').textContent=t||'';clearTimeout(noteTimer);if(t&&!keep)noteTimer=setTimeout(()=>$('note').textContent='',6000)}
function say(t){$('msg').hidden=!t;if(t)$('msg').textContent=t}

// ---------- sections ----------
let tab='live';
document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{
  tab=b.dataset.t;
  document.querySelectorAll('nav button').forEach(o=>o===b?o.setAttribute('aria-current','page'):o.removeAttribute('aria-current'));
  for(const t of['live','gallery','chess'])$(t).hidden=t!=tab;
  $('title').textContent=b.textContent;scrollTo(0,0);
  if(tab=='gallery')loadGlasses();
});

// ---------- sound ----------
let ac=null,dest,ear,playAt=0,heard=0;
function wakeSound(){
  if(!ac){
    const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;
    ac=new AC();dest=ac.createMediaStreamDestination();ear=ac.createGain();ear.gain.value=0;ear.connect(ac.destination);
  }
  if(ac.state!='running')ac.resume();
}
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
    const u=URL.createObjectURL(new Blob([i.buf],{type:i.type}));links.push(u);
    const b=document.createElement('button');b.className='tile';
    const m=document.createElement(i.kind=='video'?'video':'img');
    if(i.kind=='video'){m.muted=true;m.playsInline=true;m.preload='metadata';m.src=u+'#t=0.1';b.innerHTML='<span>Clip</span>';b.prepend(m);b.setAttribute('aria-label','Open clip')}
    else{m.src=u;m.alt='';b.append(m);b.setAttribute('aria-label','Open photo')}
    b.onclick=()=>openPhone(i);return b;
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
  openViewer(m,'',()=>toPhotos(i),async()=>{await drop(i);closeViewer()});
}
// Safari only lets secure (https) pages save to Photos, so hand the file to our https page.
function toPhotos(i){
  const w=window.open(BASE+'save.html');
  if(!w){$('vt').textContent='Safari blocked the save page. Allow pop-ups and try again.';return}
  const origin=new URL(BASE).origin;
  const t=setTimeout(()=>{removeEventListener('message',go);$('vt').textContent='The save page did not open. It needs mobile signal.'},20000);
  function go(e){if(e.source!==w||e.origin!==origin||!e.data||!e.data.rayReady)return;
    clearTimeout(t);removeEventListener('message',go);w.postMessage({name:i.name,type:i.type,buf:i.buf},origin)}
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
    b.onclick=()=>clip?openClip(f):openShot(f);$('gg').append(b);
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
    const b=await(await fetch(FILES+'/?f='+f.n)).blob();if(job!=vjob)return;
    const item={name:f.n,type:'image/jpeg',buf:await b.arrayBuffer()};vurl=URL.createObjectURL(b);
    const m=new Image();m.src=vurl;m.alt='Photo from the glasses';
    openViewer(m,'',()=>toPhotos(item),()=>remove(f));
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
async function openClip(f){
  closeViewer();const job=vjob;wakeSound();
  if(f.s>2.5e8){openViewer(null,'This clip is too big for the phone. Read the memory card on a computer instead.',null,()=>remove(f));return}
  openViewer(null,'Copying 0%',null,()=>remove(f));
  try{
    const r=await fetch(FILES+'/?f='+f.n),rd=r.body.getReader(),all=new Uint8Array(f.s);let at=0;
    for(;;){const{done,value}=await rd.read();if(job!=vjob){rd.cancel();return}if(done)break;all.set(value.subarray(0,f.s-at),at);at+=value.length;$('vt').textContent='Copying '+Math.min(99,Math.round(at*100/f.s))+'%'}
    const a=readAvi(all.buffer);if(!a.pics.length)throw new Error('empty');
    const cv=document.createElement('canvas'),g=cv.getContext('2d'),first=await decode(a.pics[0]);
    cv.width=first.width;cv.height=first.height;g.drawImage(first,0,0);
    $('media').replaceChildren(cv);$('vt').textContent='Playing it once to turn it into a normal video. Keep this open.';
    const type=videoType(),tracks=cv.captureStream(25).getVideoTracks(),parts=[];let src=null;
    if(ac&&a.pcm.length){
      const b=ac.createBuffer(1,a.pcm.length,16000);b.copyToChannel(a.pcm,0);const d=ac.createMediaStreamDestination();
      src=ac.createBufferSource();src.buffer=b;src.connect(d);src.connect(ac.destination);tracks.push(...d.stream.getAudioTracks());
    }
    const mr=new MediaRecorder(new MediaStream(tracks),{mimeType:type,videoBitsPerSecond:5e6});
    mr.ondataavailable=e=>e.data.size&&parts.push(e.data);
    const ended=new Promise(ok=>mr.onstop=ok);mr.start(1000);if(src)src.start();
    const t0=performance.now();let last=-1;
    while(job==vjob){
      const i=Math.floor((performance.now()-t0)/1000/a.step);if(i>=a.pics.length)break;
      if(i!=last){last=i;const im=await decode(a.pics[i]);g.drawImage(im,0,0,cv.width,cv.height);if(im.close)im.close()}
      await new Promise(requestAnimationFrame);
    }
    if(src)try{src.stop()}catch(e){}
    mr.stop();await ended;if(job!=vjob)return;
    const item=await keep(new Blob(parts,{type}),'video',f.n.replace(/\.avi$/i,type=='video/mp4'?'.mp4':'.webm'));
    openPhone(item);$('vt').textContent='Copied to your phone.';
  }catch(e){if(job==vjob)$('vt').textContent='Could not copy this clip. Stay close to the glasses and try again.'}
}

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
async function grabPhoto(){
  try{const r=await fetch('/photo',{cache:'no-store'});if(r.ok){await keep(await r.blob(),'img','photo-'+stamp()+'.jpg');note('Photo saved in Gallery.')}}catch(e){}
}

// ---------- picture settings ----------
const SETS=[['size','Size',['Smooth, 800 x 600','Sharper, 1024 x 768','HD, 1280 x 720 (slower)']],['wb','Light',['Automatic','Sunny','Cloudy','Office','Home','Fixed by you']],
  ['br','Brightness',-3,3],['ae','Exposure',-5,5],['ct','Contrast',-3,3],['sa','Colour',-4,4],['sh','Sharpness',-3,3],['flip','Upside down',['Normal','Flipped']],['mirror','Mirror',['Normal','Mirrored']]];
const DEF={size:0,wb:0,br:0,ae:0,ct:0,sa:1,sh:1,flip:0,mirror:0,q:10};
let info=null;
const set=(k,v)=>{if(info)info.set[k]=v;return post('/set?k='+k+'&v='+v)};
async function loadInfo(){try{const r=await fetch('/info',{cache:'no-store'});info=r.ok?await r.json():null}catch(e){info=null}return info}
function drawSets(){
  $('sets').replaceChildren(...SETS.map(([k,label,a,b])=>{
    const l=document.createElement('label');l.className='set';l.append(label);
    if(Array.isArray(a)){const s=document.createElement('select');a.forEach((t,i)=>s.add(new Option(t,i)));s.value=info.set[k];s.onchange=()=>{if(rec&&k=='size')note('The size changes after this recording.');set(k,+s.value)};l.append(s)}
    else{const i=document.createElement('input'),o=document.createElement('output');i.type='range';i.min=a;i.max=b;i.value=o.value=info.set[k];i.oninput=()=>o.value=i.value;i.onchange=()=>set(k,+i.value);l.append(i,o)}
    return l;
  }));
}
$('bs').onclick=async()=>{
  const on=$('pic').hidden;
  if(on&&!await loadInfo())return note('Picture settings need the new glasses code on the glasses.');
  if(on)drawSets();$('pic').hidden=!on;$('bs').setAttribute('aria-pressed',on);
};
$('reset').onclick=async()=>{for(const k in DEF)await set(k,DEF[k]);drawSets();note('Picture settings are back to normal.')};
// Measures the middle of the picture and nudges red, green and blue until white paper looks grey.
$('fix').onclick=async()=>{
  if(info.cam!=0x5640&&info.cam!=0x3660)return note('This camera does not support it. Try the Light setting instead.');
  if(rec)return note('Stop recording first.');
  $('fix').disabled=true;let g=[1.6,1,1.6],m;
  const apply=async()=>{const lo=Math.min(...g);g=g.map(v=>Math.min(3.99,v/lo));for(const[i,k]of['r','g','b'].entries())await set(k,Math.round(g[i]*1024));await set('wb',5)};
  const cv=document.createElement('canvas');cv.width=cv.height=32;const q=cv.getContext('2d',{willReadFrequently:true});
  for(let n=0;n<8;n++){
    note('Fixing colours, hold still. '+(n+1)+' of 8',true);await apply();await sleep(900);
    q.drawImage(c,c.width*.4,c.height*.4,c.width*.2,c.height*.2,0,0,32,32);
    const d=q.getImageData(0,0,32,32).data;m=[0,0,0];for(let i=0;i<d.length;i+=4)for(let j=0;j<3;j++)m[j]+=d[i+j]/1024;
    const a=(m[0]+m[1]+m[2])/3;if(a<25||a>245)break;
    g=g.map((v,i)=>v*Math.pow(a/Math.max(8,m[i]),1.4));
  }
  const a=(m[0]+m[1]+m[2])/3,off=(Math.max(...m)-Math.min(...m))/Math.max(a,1);
  if(a<25||a>245){await set('wb',0);note(a<25?'Too dark to measure. Try again in better light.':'Too bright to measure. Tilt the paper away from the light.')}
  else note(off<.08?'Colours fixed for this light. Choose Automatic under Light to undo it.':'Better, but still a bit off. Move to brighter light and try again.');
  drawSets();$('fix').disabled=false;
};

// ---------- live tracking ----------
let brain=null,brainUp=false,busy=false,tracks=[],nextId=1,seen=0,speed=0,box=null;
const small=document.createElement('canvas');small.width=small.height=416;const sx=small.getContext('2d',{willReadFrequently:true});
const COLOURS=['#7cb8ff','#ffb454','#7ee2a8','#ff8fa3','#d2a8ff','#ffe066'];
$('bt').onclick=()=>{
  const on=$('bt').getAttribute('aria-pressed')!='true';$('bt').setAttribute('aria-pressed',on);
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
function look(){
  if(!brainUp||busy||tab!='live')return;busy=true;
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
  ox.clearRect(0,0,ov.width,ov.height);if(!brainUp)return;
  const s=ov.width/800;ox.lineWidth=3*s;ox.font='600 '+18*s+'px system-ui';ox.textBaseline='top';
  for(const t of tracks){
    if(t.hits<2||t.miss>2)continue;
    for(const k of['x','y','w','h'])t.at[k]+=(t.to[k]-t.at[k])*.5;
    const a=t.at,col=COLOURS[t.id%COLOURS.length],label=t.name+' '+t.id,w=ox.measureText(label).width+12*s,y=Math.max(0,a.y-26*s);
    ox.strokeStyle=ox.fillStyle=col;ox.strokeRect(a.x,a.y,a.w,a.h);ox.fillRect(a.x,y,w,26*s);ox.fillStyle='#0b1014';ox.fillText(label,a.x+6*s,y+4*s);
  }
}

// ---------- live picture ----------
let seq=0,apos=0,photo=-1,n=0,tf=performance.now(),bat=0,drawn=false,old=false;
async function decode(b){
  if(window.createImageBitmap)return createImageBitmap(b);
  const i=new Image(),u=URL.createObjectURL(b);i.src=u;await i.decode();URL.revokeObjectURL(u);return i;
}
function state(h){
  const s=(h||'').split(',').map(Number);if(s.length<7)return;
  seq=s[0];if(photo>=0&&s[2]!=photo&&s[2])grabPhoto();photo=s[2];bat=s[5];if(drawn)setRec(!!s[1]);
}
setInterval(()=>{
  const now=performance.now(),fps=Math.round(n*1000/(now-tf));speed=Math.round(seen*1000/(now-tf));n=seen=0;tf=now;
  $('st').textContent=fps+' fps'+(brainUp?', tracking '+speed+'/s':'')+(bat>2800&&bat<4500?', '+(bat/1000).toFixed(2)+' V':'');
  if(rec){const s=Math.floor((Date.now()-t0)/1000);$('rec').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
},1000);
(async()=>{let bad=0;for(;;){
  const stop=new AbortController(),to=setTimeout(()=>stop.abort(),5000);
  try{
    const r=await fetch(old?'/frame?after='+seq:'/av?after='+seq+'&a='+apos,{cache:'no-store',signal:stop.signal});
    if(r.status==404&&!old){old=true;clearTimeout(to);continue} // glasses still on the version 4 code
    if(r.status==200){
      let pic;
      if(old)pic=await r.blob();
      else{const b=await r.arrayBuffer(),[len,next]=r.headers.get('X-Av').split(',').map(Number);apos=next;pic=new Blob([new Uint8Array(b,0,len)],{type:'image/jpeg'});sound(new Int16Array(b.slice(len)))}
      const i=await decode(pic);
      if(c.width!=i.width||c.height!=i.height){c.width=ov.width=i.width;c.height=ov.height=i.height}
      x.drawImage(i,0,0);if(i.close)i.close();drawn=true;n++;bad=0;say('');drawTracks();look();
    }else{const t=await r.text();if(++bad>3)say(t||'No picture from the camera');await sleep(200)}
    state(r.headers.get('X-State'));
  }catch(e){if(++bad>2){say('Lost the glasses. Check they are on and your hotspot is on.');seq=0}await sleep(400)}
  clearTimeout(to);
}})();
showPhone();loadInfo();
})();
