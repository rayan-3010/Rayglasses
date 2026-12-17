// page.h: the web page your phone sees. Stored on the glasses themselves.
#pragma once
// LOADER fetches the real app from Netlify. With no signal it falls back to PAGE, the basic copy below.
const char LOADER[] = R"HTML(<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Ray glasses</title></head>
<body style="background:#000;color:#f5f5f7;font:600 20px system-ui;padding:32px 20px">Opening your glasses
<script>const basic=()=>{if(!window.RAY_APP)location.replace('/basic')};setTimeout(basic,7000)</script>
<script>const t=location.search.match(/^\?preview=(\d+)$/),a=document.createElement('script');a.onerror=basic; // ?preview=3 tries the test version from pull request 3
a.src='https://'+(t?'deploy-preview-'+t[1]+'--':'')+'rayglasses.netlify.app/app.js';document.head.append(a)</script>
</body></html>)HTML";

const char PAGE[] = R"HTML(<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Ray glasses</title>
<style>
*{box-sizing:border-box;margin:0}
body{background:#101214;color:#f2f3f4;font:16px/1.4 -apple-system,system-ui,sans-serif;padding:env(safe-area-inset-top) 16px calc(24px + env(safe-area-inset-bottom));max-width:720px;margin:auto}
header{display:flex;justify-content:space-between;align-items:center;padding:14px 0}
h1{font-size:18px;font-weight:600}
#st{font-size:14px;color:#a9b0b6;text-align:right}
#view{position:relative;background:#000;border-radius:12px;overflow:hidden}
canvas{display:block;width:100%;height:auto}
#rec{position:absolute;top:10px;left:10px;background:#d92d20;color:#fff;border-radius:6px;padding:3px 9px;font-size:14px;font-weight:600;font-variant-numeric:tabular-nums}
#msg{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;background:rgba(0,0,0,.65)}
[hidden]{display:none!important}
.row{display:flex;gap:10px;margin:14px 0}
button{flex:1;min-height:52px;border:0;border-radius:12px;background:#2a2f34;color:#fff;font:600 16px system-ui}
button:active{opacity:.7}
button.on{background:#d92d20}
h2{font-size:16px;font-weight:600;margin:22px 0 8px}
p{color:#a9b0b6;font-size:14px}
a{color:#7cb8ff}
.cap{margin:12px 0}
.cap img,.cap video{width:100%;border-radius:12px;display:block}
.cap a{display:inline-block;padding:10px 0}
</style></head><body>
<header><h1>Ray glasses</h1><div id="st">Connecting</div></header>
<div id="view"><canvas id="c" width="800" height="600"></canvas><div id="rec" hidden>0:00</div><div id="msg">Connecting to the glasses</div></div>
<div class="row"><button id="bp">Take photo</button><button id="br">Record</button></div>
<p id="chess" hidden>Chess mode only works in the full app, which needs mobile signal.</p>
<h2>Captures</h2>
<p id="empty">Photos and clips show up here. Save them before you close this page.</p>
<div id="caps"></div>
<p id="sd" hidden><a id="sdl">Open files on the glasses</a></p>
<script>
const $=i=>document.getElementById(i),c=$('c'),x=c.getContext('2d');
let seq=0,photo=-1,rec=false,mr=null,t0=0,n=0,fps=0,tf=performance.now(),bat=0,drawn=false;
$('sdl').href='http://'+location.hostname+':'+(window.SDPORT||81)+'/';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const cmd=d=>fetch('/cmd?do='+d,{method:'POST'}).catch(()=>{});
$('bp').onclick=()=>cmd('photo');
$('br').onclick=()=>cmd('record');
function say(t){$('msg').hidden=!t;if(t)$('msg').textContent=t}
function add(blob,kind,name){
  $('empty').hidden=true;
  const u=URL.createObjectURL(blob),d=document.createElement('div'),m=document.createElement(kind),a=document.createElement('a');
  d.className='cap';m.src=u;if(kind=='video'){m.controls=true;m.playsInline=true}else m.alt='Photo from the glasses';
  a.href=u;a.download=name;a.textContent='Save '+(kind=='video'?'clip':'photo');
  d.append(m,a);$('caps').prepend(d);
}
const stamp=()=>new Date().toLocaleString('sv').replace(/[: ]/g,'-');
function startClip(){
  if(!window.MediaRecorder||!c.captureStream)return;
  const type=['video/mp4','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  if(!type)return;
  try{
    const parts=[];mr=new MediaRecorder(c.captureStream(20),{mimeType:type,videoBitsPerSecond:4e6});
    mr.ondataavailable=e=>{if(e.data.size)parts.push(e.data)};
    mr.onstop=()=>{if(parts.length)add(new Blob(parts,{type}),'video','clip-'+stamp()+(type=='video/mp4'?'.mp4':'.webm'))};
    mr.start(1000);
  }catch(e){mr=null}
}
function stopClip(){if(mr&&mr.state!='inactive')mr.stop();mr=null}
function setRec(on){
  if(on==rec)return;rec=on;$('rec').hidden=!on;$('br').classList.toggle('on',on);$('br').textContent=on?'Stop':'Record';
  if(on){t0=Date.now();startClip()}else stopClip();
}
async function state(h){
  const s=(h||'').split(',').map(Number);if(s.length<7)return;
  seq=s[0];
  if(photo>=0&&s[2]!=photo)fetch('/photo',{cache:'no-store'}).then(r=>r.ok?r.blob():null).then(b=>b&&add(b,'img','photo-'+stamp()+'.jpg')).catch(()=>{});
  photo=s[2];$('chess').hidden=!s[3];$('sd').hidden=!s[6];bat=s[5];
  if(drawn)setRec(!!s[1]);
}
async function decode(b){
  if(window.createImageBitmap)return createImageBitmap(b);
  const i=new Image(),u=URL.createObjectURL(b);i.src=u;await i.decode();URL.revokeObjectURL(u);return i;
}
setInterval(()=>{
  const now=performance.now();fps=Math.round(n*1000/(now-tf));n=0;tf=now;
  $('st').textContent=fps+' fps'+(bat>2800&&bat<4500?', battery '+(bat/1000).toFixed(2)+' V':'');
  if(rec){const s=Math.floor((Date.now()-t0)/1000);$('rec').textContent=Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
},1000);
(async()=>{let bad=0;for(;;){
  const ac=new AbortController(),to=setTimeout(()=>ac.abort(),4000);
  try{
    const r=await fetch('/frame?after='+seq,{cache:'no-store',signal:ac.signal});
    if(r.status==200){
      const i=await decode(await r.blob());
      if(c.width!=i.width||c.height!=i.height){c.width=i.width;c.height=i.height}
      x.drawImage(i,0,0);if(i.close)i.close();drawn=true;n++;bad=0;say('');
    }else{const t=await r.text();if(++bad>3)say(t||'No picture from the camera');await sleep(200)}
    await state(r.headers.get('X-State'));
  }catch(e){if(++bad>2){say('Lost the glasses. Check they are on and your hotspot is on.');seq=0}await sleep(400)}
  clearTimeout(to);
}})();
</script></body></html>)HTML";
