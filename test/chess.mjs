// Checks that chess mode keeps up with a game read through a shaky, sometimes wrong camera. Run: node test/chess.mjs
import assert from 'node:assert';
import{Follower,words}from'../site/chess.js';
import{Position}from'../site/chess1/rules/position.js';
import{parseSan}from'../site/chess1/rules/san.js';
import{makeBoardFen}from'../site/chess1/rules/board.js';
import{pieceToLabel,EMPTY}from'../site/chess1/constants.js';

let seed=7;const rnd=()=>(seed=seed*16807%2147483647)/2147483647;
// What the model says about a position: mostly sure and right, with one square in 64 wrong now and then
function look(p,wrong=.5){
  const bad=rnd()<wrong?rnd()*64|0:-1;
  return Array.from({length:64},(_,q)=>{const piece=p.board.get(q);let l=piece?pieceToLabel(piece):EMPTY;if(q==bad)l=rnd()*13|0;
    return Array.from({length:13},(_,j)=>j==l?.94:.005)});
}
const where=f=>f.game&&makeBoardFen(f.position.board),now=()=>clock+=250;let clock=0;
const watch=(f,p,n,mine='white')=>{for(let i=0;i<n;i++)f.read(look(p),now(),mine)};
const play=(p,text)=>text.split(' ').forEach(s=>p.play(parseSan(p,s)));
const same=(f,p,what)=>{assert.equal(where(f),makeBoardFen(p.board),what);assert.equal(f.position.turn,p.turn,what+': turn')};

// a whole opening from the start, castling included
let f=new Follower(),p=Position.default();watch(f,p,10);same(f,p,'start');
for(const s of 'e4 e5 Nf3 Nc6 Bc4 Bc5 O-O Nf6 d3 d6 Bg5 h6 Bxf6 Qxf6'.split(' ')){play(p,s);watch(f,p,12);same(f,p,s)}

// looked away while four moves were played
play(p,'Nc3 Bg4 Nd5 Qd8');watch(f,p,40);same(f,p,'after looking away');

// switched on in the middle of a game, on the other side's turn: the first guess is wrong, then it puts itself right
f=new Follower();play(p,'c3');watch(f,p,10,'white');assert.equal(f.position.turn,'white');
play(p,'O-O');watch(f,p,40,'white');same(f,p,'turn put right');

// an empty table is not a position
f=new Follower();const none=Array.from({length:64},()=>Array.from({length:13},(_,j)=>j==EMPTY?.94:.005));
for(let i=0;i<20;i++)f.read(none,now(),'white');assert.ok(!f.game||f.position,'no crash on an empty board');

// spoken moves
const at=fen=>Position.fromFen(fen);
assert.equal(words(Position.default(),'g1f3').speech,'Knight G 1 to F 3');
assert.equal(words(at('r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1'),'e1c1').text,'Castle queenside');
assert.equal(words(at('7k/P7/8/8/8/8/8/K7 w - - 0 1'),'a7a8q').text,'Pawn a7 to a8, promote to queen, check');
assert.equal(words(at('4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1'),'e5d6').text,'Pawn e5 takes d6');
console.log('chess follows the game: ok');
