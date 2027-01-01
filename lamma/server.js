const express=require('express'),fs=require('fs'),path=require('path');
const app=express(),http=require('http').createServer(app),io=require('socket.io')(http);
const CODE=process.env.ROOM_CODE||'1234', FILE=path.join(__dirname,'data.json');
const TEXT=['general','games','study'], VOICE=['Lounge','Gaming','Quiet study','Music'];
let msgs={};try{msgs=JSON.parse(fs.readFileSync(FILE))}catch{}
const users=new Map();
app.use(express.static(path.join(__dirname,'public')));
const list=()=>io.to('in').emit('users',[...users].map(([id,u])=>({id,...u})));
const str=(v,n)=>String(v??'').trim().slice(0,n);
io.on('connection',s=>{
  s.on('join',(d,ok)=>{
    if(typeof ok!=='function')return;
    if(str(d?.code,40)!==CODE)return ok({error:'Wrong room code'});
    const name=str(d.name,20); if(!name)return ok({error:'Enter your name'});
    users.set(s.id,{name,status:'Online',note:'',since:Date.now(),voice:null});
    s.join('in'); ok({TEXT,VOICE,msgs}); list();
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
    u.status=d.status;u.tok=['star','heart','bolt','events','crown','cat','frog','bear','robot','alien','king'].includes(d.tok)?d.tok:'';u.note=str(d.note,40);u.since=Date.now();list();
    if(d.status==='Need a player')s.to('in').emit('invite',{name:u.name,note:u.note});
  });
  on('voice-join',(u,d)=>{
    if(!VOICE.includes(d.room))return; leave(u);
    const peers=[...users].filter(([,x])=>x.voice===d.room).map(([id])=>id);
    u.voice=d.room; s.emit('peers',peers); list();
  });
  on('sfx',(u,d)=>{if(!u.voice||Date.now()-(u.sfx||0)<1500)return;u.sfx=Date.now();for(const [id,x] of users)if(x.voice===u.voice)io.to(id).emit('sfx',{name:String(d.name).slice(0,10),from:u.name})});
  on('voice-leave',u=>{leave(u);list()});
  on('signal',(u,d)=>{const t=users.get(d.to); if(t&&u.voice&&t.voice===u.voice)io.to(d.to).emit('signal',{from:s.id,data:d.data})});
  function leave(u){ if(!u.voice)return; for(const [id,x] of users) if(id!==s.id&&x.voice===u.voice)io.to(id).emit('left',s.id); u.voice=null; }
  s.on('disconnect',()=>{const u=users.get(s.id); if(u){leave(u);users.delete(s.id);list()}});
});
http.listen(process.env.PORT||3000,()=>console.log('http://localhost:'+(process.env.PORT||3000)));
