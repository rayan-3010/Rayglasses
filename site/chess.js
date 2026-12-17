// Chess mode. Reads a real board through the glasses, keeps track of the game, and asks Stockfish for the best move.
// Everything runs on the phone. The board reader in chess1/ is ChessCam's (MIT).
import{loadModel}from'./chess1/vision/model.js';
import{AutoCrop}from'./chess1/vision/autoCrop.js';
import{goodFit,boardDirection}from'./chess1/vision/board.js';
import{BeamTracker}from'./chess1/vision/beamTracker.js';
import{stateToBoard}from'./chess1/vision/position.js';
import{makeBoard}from'./chess1/chess/board.js';
import{Position}from'./chess1/rules/position.js';
import{parseUci}from'./chess1/rules/san.js';
import{makeSquare,opposite}from'./chess1/rules/board.js';
import{START_FEN}from'./chess1/constants.js';

const HERE=new URL('.',import.meta.url).href;
const START=Position.fromFen(START_FEN).board;
const differ=(a,b)=>a.squares.reduce((n,v,i)=>n+(v!=b.squares[i]),0);

// ---------- following the game ----------
// Takes one reading of the board at a time. The tracker follows legal moves. When you look away and miss some,
// the board stops matching the game, so the position is read afresh.
export class Follower{
  constructor(){this.reset()}
  reset(){this.game=null;this.avg=null;this.reads=0;this.lost=0;this.still=0;this.was='';this.tracker=new BeamTracker()}
  get position(){return this.game&&makeBoard(this.game).position}
  // Returns true when the position changed. mine: the colour the wearer plays.
  read(update,now,mine){
    this.avg=this.avg?this.avg.map((row,i)=>row.map((v,j)=>v*.6+update[i][j]*.4)):update;this.reads++;
    const seen=stateToBoard(this.avg),key=seen.squares.join();if(key!=this.was){this.was=key;this.still=now}
    if(!this.game)return this.reads>=4&&now-this.still>=500&&this.adopt(seen,mine);
    const next=this.tracker.update(update,now,this.game);
    if(next){this.lost=0;this.game={...this.game,moves:next.board.moves};return true}
    const at=this.position,off=differ(at.board,seen);
    if(off<2){this.lost=0;return false} // every move changes two squares, so one is only a misread
    if(!this.lost)this.lost=now;
    if(now-this.lost<2500||now-this.still<1500)return false;
    return this.otherSideMoved(at,seen)||(now-this.lost>5000&&off>2&&this.adopt(seen,mine));
  }
  set(position){this.game={start:position.fen(),moves:'',fromOpponent:false};this.tracker=new BeamTracker();this.lost=0;return true}
  // We guessed wrongly whose turn it was, and the other side has just moved
  otherSideMoved(at,seen){
    const setup={...at.toSetup(),turn:opposite(at.turn),epSquare:undefined};if(Position.validate(setup))return false;
    const from=Position.fromSetup(setup);
    for(const m of from.legalMoves()){const p=from.clone();p.play(m);if(!differ(p.board,seen))return this.set(p)}
    return false;
  }
  adopt(seen,mine){
    if(differ(seen,START)<=2)return this.set(Position.fromFen(START_FEN));
    for(const turn of[mine,opposite(mine)]){ // nobody can tell whose turn it is from one look, so assume it is yours
      const setup={board:seen,turn,castling:15,epSquare:undefined,halfmoves:0,fullmoves:1}; // fromSetup drops castling the board rules out
      if(!Position.validate(setup))return this.set(Position.fromSetup(setup));
    }
    return false;
  }
}

// ---------- Stockfish ----------
export class Engine{
  constructor(){
    // A worker must start from the page's own address, so a tiny local one pulls in the real file. It reads where its .wasm is after the #
    const url=URL.createObjectURL(new Blob(['importScripts('+JSON.stringify(HERE+'chess1/stockfish-19-lite-single.js')+')'],{type:'text/javascript'}));
    this.w=new Worker(url+'#'+encodeURIComponent(HERE+'chess1/stockfish-19-lite-single.wasm'));
    this.waiting=0;this.w.onmessage=e=>this.line(String(e.data));
    this.w.onerror=()=>this.onfail&&this.onfail();
    this.w.postMessage('uci');this.w.postMessage('setoption name UCI_ShowWDL value true');
  }
  ask(fen,report){this.report=report;this.w.postMessage('stop');this.w.postMessage('position fen '+fen);this.w.postMessage('go movetime 1200');this.waiting++}
  line(t){
    if(t.startsWith('bestmove')){if(!--this.waiting)this.report({best:t.split(' ')[1]});return}
    const m=this.waiting==1&&/ wdl (\d+) (\d+) (\d+)/.exec(t); // anything earlier belongs to an old position
    if(m)this.report({chance:(+m[1]+m[2]/2)/10});
  }
  close(){this.w.terminate()}
}

// ---------- words ----------
const say=q=>q[0].toUpperCase()+' '+q[1];
export function words(position,uci){
  const m=parseUci(uci),p=position.board.get(m.from),to=position.board.get(m.to),file=s=>s&7;
  const castle=p.role=='king'&&Math.abs(file(m.from)-file(m.to))>1;
  const next=position.clone();next.play(m);const end=next.isCheckmate()?', checkmate':next.isCheck()?', check':'';
  if(castle)return{text:(file(m.to)>file(m.from)?'Castle kingside':'Castle queenside')+end,from:m.from,to:m.to};
  const name=p.role[0].toUpperCase()+p.role.slice(1),a=makeSquare(m.from),b=makeSquare(m.to),takes=to||(p.role=='pawn'&&file(m.from)!=file(m.to));
  const tail=(m.promotion?', promote to '+m.promotion:'')+end,f=q=>name+' '+q(a)+(takes?' takes ':' to ')+q(b)+tail;
  return{text:f(q=>q),speech:f(say),from:m.from,to:m.to};
}

// ---------- drawing ----------
// Maps board units (0 to 8 across from a8, 0 to 8 down) onto the picture, from where the four corners are
function mapper([a,b,c,d]){
  const x1=b[0]-c[0],x2=d[0]-c[0],x3=a[0]-b[0]+c[0]-d[0],y1=b[1]-c[1],y2=d[1]-c[1],y3=a[1]-b[1]+c[1]-d[1],z=x1*y2-x2*y1;
  const g=(x3*y2-x2*y3)/z,h=(x1*y3-x3*y1)/z;
  return(u,v)=>{u/=8;v/=8;const w=g*u+h*v+1;return[((b[0]-a[0]+g*b[0])*u+(d[0]-a[0]+h*d[0])*v+a[0])/w,((b[1]-a[1]+g*b[1])*u+(d[1]-a[1]+h*d[1])*v+a[1])/w]};
}
const ICON={king:'♚',queen:'♛',rook:'♜',bishop:'♝',knight:'♞',pawn:'♟'};

export class Chess{
  // look: gets {status, move, chance, mine, speak} whenever something changes
  constructor(look){
    this.look=look;this.crop=new AutoCrop();this.follow=new Follower();this.side=null;this.auto=null;this.corners=null;this.seenAt=-1e9;
    this.pic=document.createElement('canvas');this.g=this.pic.getContext('2d');this.due=0;this.move=null;this.over=false;this.asked='';
    this.view={status:'Loading chess mode. The first time downloads about 35 MB.',move:'',chance:null,mine:null};look(this.view);
  }
  async open(){
    this.engine=new Engine();this.engine.onfail=()=>this.tell({status:'Stockfish could not start. Check your signal and try again.'});
    this.model=await loadModel({modelUrl:HERE+'chess1/chess.tflite'});
    if(this.over)return this.model.delete();
    this.ready=true;this.tell({status:'Look at the board so all of it is in view.'});
  }
  close(){this.over=true;this.ready=false;if(this.engine)this.engine.close();if(this.model)this.model.delete()}
  tell(o){if(!this.over){Object.assign(this.view,{speak:null},o);this.look(this.view)}}
  get mine(){return this.side||this.auto||'white'}
  setSide(s){this.side=s;this.asked='';this.tell({mine:s});this.think()}
  again(){this.follow.reset();this.move=null;this.asked='';this.tell({status:'Reading the board.',move:'',chance:null})}
  // Give it every picture. It takes one when it is free, at most four a second.
  async frame(img){
    const now=performance.now();if(!this.ready||this.busy||now<this.due)return;this.busy=true;this.due=now+250;
    try{
      if(this.pic.width!=img.width||this.pic.height!=img.height){this.pic.width=img.width;this.pic.height=img.height;this.crop.reset()}
      this.g.drawImage(img,0,0);const w=this.pic.videoWidth=this.pic.width,h=this.pic.videoHeight=this.pic.height;
      let d=await this.model.detect(this.pic,this.crop.roi);
      const closer=this.crop.propose(d.board,w,h);if(closer)d=await this.model.detect(this.pic,closer); // a small board needs a second, closer look
      if(this.over)return;
      const use=this.crop.update(d.board,w,h,now);
      if(goodFit(d.board)){
        this.corners=this.corners&&now-this.seenAt<1000?this.corners.map((c,i)=>c.map((v,k)=>v*.4+d.board.corners[i][k]*.6)):d.board.corners;this.seenAt=now;
        // You sit at your own side, so the side nearest you is yours
        if(!this.follow.game&&!this.side){const up=boardDirection(d.board.corners);this.auto=up[1]<0?'white':'black'}
      }else if(now-this.seenAt>3000&&this.view.status!='Cannot see the board.')this.tell({status:'Cannot see the board.'});
      if(!use||!d.update.every(r=>r.every(Number.isFinite)))return;
      if(this.follow.read(d.update,now,this.mine))this.think();
      else if(this.view.status=='Cannot see the board.'||!this.follow.game&&this.view.status!='Reading the board.')this.tell({status:this.follow.game?this.turn():'Reading the board.'});
    }catch(e){console.error(e);if(!this.over)this.tell({status:'Chess mode stopped working. Turn it off and on again.'})}finally{this.busy=false}
  }
  turn(){const p=this.follow.position;return p.turn==this.mine?'Your turn':'Their turn'}
  think(){
    const p=this.follow.position;if(!p||this.over)return;const fen=p.fen();if(fen==this.asked)return;this.asked=fen;this.move=null;
    const mine=this.mine,my=p.turn==mine;
    if(p.isCheckmate())return this.tell({mine,move:'',chance:my?0:100,status:'Checkmate. '+(my?'They win.':'You win.'),speak:my?'Checkmate':'Checkmate, you win'});
    if(p.isStalemate()||p.isInsufficientMaterial())return this.tell({mine,move:'',chance:50,status:'It is a draw.',speak:'It is a draw'});
    this.tell({mine,status:my?'Your turn. Thinking.':'Their turn',move:''});
    this.engine.ask(fen,r=>{
      if(fen!=this.asked)return;
      if(r.chance!=null)return this.tell({chance:my?r.chance:100-r.chance});
      if(!my||!r.best||r.best=='(none)')return;
      this.move=words(p,r.best);this.tell({status:'Your turn',move:this.move.text,speak:this.move.speech||this.move.text});
    });
  }
  draw(o){
    if(!this.corners||performance.now()-this.seenAt>1500)return;
    const at=mapper(this.corners),s=o.canvas.width/800,quad=(x,y,n=1)=>{o.beginPath();for(const[u,v]of[[x,y],[x+n,y],[x+n,y+n],[x,y+n]])o.lineTo(...at(u,v));o.closePath()};
    const spot=q=>[q&7,7-(q>>3)];
    o.save();o.lineJoin='round';o.lineWidth=4*s;o.strokeStyle='#5ac8fa';quad(0,0,8);o.stroke();
    const board=this.follow.position&&this.follow.position.board;
    if(board){
      o.textAlign='center';o.textBaseline='middle';o.lineWidth=2*s;
      for(let q=0;q<64;q++){
        const p=board.get(q);if(!p)continue;const[x,y]=spot(q),white=p.color=='white';
        o.strokeStyle=white?'#fff':'#ffb454';quad(x,y);o.stroke();
        const[cx,cy]=at(x+.5,y+.5),r=Math.max(7*s,Math.hypot(at(x+1,y+.5)[0]-at(x,y+.5)[0],at(x+1,y+.5)[1]-at(x,y+.5)[1])*.24);
        o.beginPath();o.arc(cx,cy,r,0,7);o.fillStyle=white?'#fff':'#ffb454';o.fill();
        o.fillStyle='#0b1014';o.font=r*1.6+'px system-ui';o.fillText(ICON[p.role]+'︎',cx,cy);
      }
    }
    if(this.move){
      const[a,b]=[this.move.from,this.move.to].map(spot),p=at(a[0]+.5,a[1]+.5),q=at(b[0]+.5,b[1]+.5),t=Math.atan2(q[1]-p[1],q[0]-p[0]),n=20*s;
      o.strokeStyle=o.fillStyle='#30d158';o.lineWidth=3*s;quad(...b);o.stroke();o.lineWidth=8*s;o.lineCap='round';
      o.beginPath();o.moveTo(...p);o.lineTo(q[0]-n*.8*Math.cos(t),q[1]-n*.8*Math.sin(t));o.stroke();
      o.beginPath();o.moveTo(...q);for(const k of[.45,-.45])o.lineTo(q[0]-n*1.5*Math.cos(t+k),q[1]-n*1.5*Math.sin(t+k));o.closePath();o.fill();
    }
    o.restore();
  }
}
