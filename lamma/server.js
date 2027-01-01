const express=require('express'),fs=require('fs'),path=require('path');
const app=express(),http=require('http').createServer(app),io=require('socket.io')(http);
const CODE=process.env.ROOM_CODE||'1234', FILE=path.join(__dirname,'data.json');
const TEXT=['general','games','study'], VOICE=['Lounge','Gaming','Quiet study','Music'];
let msgs={};try{msgs=JSON.parse(fs.readFileSync(FILE))}catch{}
const users=new Map();
app.use(express.static(path.join(__dirname,'public')));
const list=()=>io.to('in').emit('users',[...users].map(([id,u])=>({id,...u})));
const str=(v,n)=>String(v??'').trim().slice(0,n);
const newXo=()=>({b:Array(9).fill(''),p:{},names:{},turn:'X',win:''});let xo=newXo();
const sendXo=to=>to.emit('xo',{b:xo.b,names:xo.names,turn:xo.turn,win:xo.win});
io.on('connection',s=>{
  s.on('disconnect',()=>{if(Object.values(xo.p).includes(s.id)){xo=newXo();sendXo(io.to('in'))}});
  s.on('join',(d,ok)=>{
    if(typeof ok!=='function')return;
    if(str(d?.code,40)!==CODE)return ok({error:'Wrong room code'});
    const name=str(d.name,20); if(!name)return ok({error:'Enter your name'});
    users.set(s.id,{name,status:'Online',note:'',since:Date.now(),voice:null});
    s.join('in'); ok({TEXT,VOICE,msgs}); list(); sendXo(s);
  });
  const on=(ev,fn)=>s.on(ev,d=>{const u=users.get(s.id); if(u)fn(u,d||{})});
  on('msg',(u,d)=>{
    const text=str(d.text,800); if(!TEXT.includes(d.ch)||!text)return;
    const m={name:u.name,text,at:Date.now()};
    (msgs[d.ch]=msgs[d.ch]||[]).push(m); msgs[d.ch]=msgs[d.ch].slice(-200);
    fs.writeFile(FILE,JSON.stringify(msgs),()=>{});
    io.to('in').emit('msg',{ch:d.ch,...m});
  });
  on('status',(u,d)=>{
    if(!['Online','Playing','Need a player','Studying','Busy'].includes(d.status))return;
    const was=u.status;u.status=d.status;u.hat=['cap','glasses','phones','crown'].includes(d.hat)?d.hat:'';u.xp=Math.max(0,Math.min(1e7,Number(d.xp)||0));u.tok=['star','heart','bolt','events','crown','cat','frog','bear','robot','alien','king'].includes(d.tok)?d.tok:'';u.note=str(d.note,40);u.since=Date.now();list();
    if(d.status==='Need a player'&&was!==d.status)s.to('in').emit('invite',{name:u.name,note:u.note});
  });
  on('voice-join',(u,d)=>{
    if(!VOICE.includes(d.room))return; leave(u);
    const peers=[...users].filter(([,x])=>x.voice===d.room).map(([id])=>id);
    u.voice=d.room; s.emit('peers',peers); list();
  });
  on('sfx',(u,d)=>{if(!u.voice||Date.now()-(u.sfx||0)<1500)return;u.sfx=Date.now();for(const [id,x] of users)if(x.voice===u.voice)io.to(id).emit('sfx',{name:String(d.name).slice(0,10),from:u.name})});
  on('xo',(u,d)=>{
    if(d.reset){if(!xo.win&&!Object.values(xo.p).includes(s.id))return;xo=newXo()}
    else{const t=xo.turn,other=t==='X'?'O':'X';if(xo.win||!Number.isInteger(d.i)||d.i<0||d.i>8||xo.b[d.i])return;
      if(!xo.p[t]){if(xo.p[other]===s.id)return;xo.p[t]=s.id;xo.names[t]=u.name}if(xo.p[t]!==s.id)return;xo.b[d.i]=t;
      if([[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]].some(l=>l.every(i=>xo.b[i]===t)))xo.win=u.name;else if(xo.b.every(Boolean))xo.win='draw';else xo.turn=other}
    sendXo(io.to('in'))});
  on('voice-leave',u=>{leave(u);list()});
  on('signal',(u,d)=>{const t=users.get(d.to); if(t&&u.voice&&t.voice===u.voice)io.to(d.to).emit('signal',{from:s.id,data:d.data})});
  function leave(u){ if(!u.voice)return; for(const [id,x] of users) if(id!==s.id&&x.voice===u.voice)io.to(id).emit('left',s.id); u.voice=null; }
  s.on('disconnect',()=>{const u=users.get(s.id); if(u){leave(u);users.delete(s.id);list()}});
});
http.listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
