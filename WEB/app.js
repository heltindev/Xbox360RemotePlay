"use strict";
const $=id=>document.getElementById(id);
const words={en:{token:"Session token",connect:"Connect",disconnect:"Disconnect",waiting:"Connect to the local gateway to view the console.",fullscreen:"Fullscreen",controls:"Controller",keys:"Keyboard: arrows, Z/X/A/S, Q/W, Enter, Backspace. Standard browser gamepad supported when enabled.",notice:"Audio and native console hosting are not implemented."},pt:{token:"Token da sessão",connect:"Conectar",disconnect:"Desconectar",waiting:"Conecte ao gateway local para ver o console.",fullscreen:"Tela cheia",controls:"Controle",keys:"Teclado: setas, Z/X/A/S, Q/W, Enter, Backspace. Controle compatível com Gamepad API quando habilitado.",notice:"Áudio e hospedagem no console ainda não implementados."}};
$("lang").onchange=()=>{const l=$("lang").value;document.documentElement.lang=l;document.querySelectorAll("[data-t]").forEach(e=>e.textContent=words[l][e.dataset.t]);};
let token="",generation=0,url="",enabled=false,busy=false;
const headers=()=>({Authorization:"Bearer "+token});
async function api(path,options={}){return fetch(path,{...options,headers:{...headers(),...(options.headers||{})},cache:"no-store"});}
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const keys={ArrowUp:1,ArrowDown:2,ArrowLeft:4,ArrowRight:8,Enter:16,Backspace:32,KeyQ:256,KeyW:512,KeyZ:4096,KeyX:8192,KeyA:16384,KeyS:32768};
const pressed=new Set(),touch=new Set();
const pad=[["↑",1],["↓",2],["←",4],["→",8],["START",16],["BACK",32],["LB",256],["RB",512],["A",4096],["B",8192],["X",16384],["Y",32768]];
for(const [name,bit] of pad){const b=document.createElement("button");b.textContent=name;b.onpointerdown=e=>{e.preventDefault();b.setPointerCapture(e.pointerId);touch.add(bit);};for(const ev of ["pointerup","pointercancel","lostpointercapture"])b.addEventListener(ev,()=>touch.delete(bit));$("pad").append(b);}
addEventListener("keydown",e=>{if(enabled&&keys[e.code]&&!["INPUT","SELECT"].includes(document.activeElement.tagName)){e.preventDefault();pressed.add(e.code);}});
addEventListener("keyup",e=>pressed.delete(e.code));
function clear(){pressed.clear();touch.clear();}
addEventListener("blur",clear);document.addEventListener("visibilitychange",clear);
function state(){let buttons=0,lt=0,rt=0,lx=0,ly=0,rx=0,ry=0;for(const k of pressed)buttons|=keys[k];for(const bit of touch)buttons|=bit;
 const g=document.hasFocus()&&!document.hidden&&navigator.getGamepads?Array.from(navigator.getGamepads()).find(p=>p&&p.mapping==="standard"):null;
 if(g){const map=[4096,8192,16384,32768,256,512,0,0,32,16,64,128,1,2,4,8];map.forEach((bit,i)=>{if(g.buttons[i]?.pressed)buttons|=bit;});lt=Math.round((g.buttons[6]?.value||0)*255);rt=Math.round((g.buttons[7]?.value||0)*255);const ax=i=>Math.abs(g.axes[i]||0)<.12?0:Math.round(Math.max(-1,Math.min(1,g.axes[i]))*32767);lx=ax(0);ly=-ax(1);rx=ax(2);ry=-ax(3);}
 return {buttons,lt,rt,lx,ly,rx,ry};}
async function sendInput(s){return api("/api/input",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(s)});}
setInterval(async()=>{if(!enabled||!token||busy)return;busy=true;try{await sendInput(state());}catch{}finally{busy=false;}},50);
async function disconnect(){generation++;clear();const t=token;enabled=false;token="";if(t)fetch("/api/input",{method:"POST",headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},body:JSON.stringify({buttons:0,lt:0,rt:0,lx:0,ly:0,rx:0,ry:0}),keepalive:true}).catch(()=>{});$("state").textContent="Disconnected";$("inputstatus").textContent="Input disabled";$("screen").hidden=true;$("message").hidden=false;if(url){URL.revokeObjectURL(url);url="";}}
$("disconnect").onclick=disconnect;
$("fullscreen").onclick=()=>document.fullscreenElement?document.exitFullscreen():$("player").requestFullscreen?.();
$("connect").onclick=async()=>{await disconnect();token=$("token").value.trim();if(!token)return;const id=++generation;let seq=-1,lastStatus=0;
 while(id===generation){try{const r=await api("/api/status");if(!r.ok)throw Error("Connection or token rejected");const s=await r.json();if(id!==generation)break;enabled=s.input;$("inputstatus").textContent=enabled?"Controller enabled (experimental)":"Input disabled";$("state").textContent=s.connected?"Connected":s.error;$("fps").textContent=s.fps+" FPS";$("size").textContent=s.width+" × "+s.height;$("latency").textContent=s.capture_ms+" ms capture";$("bandwidth").textContent=s.kbps+" kbps";if(!s.connected){$("screen").hidden=true;$("message").hidden=false;}else if(s.seq!==seq){const f=await api("/api/frame");if(f.ok){const blob=await f.blob();if(id!==generation)break;const next=URL.createObjectURL(blob);const old=url;url=next;$("screen").src=next;$("screen").hidden=false;$("message").hidden=true;if(old)URL.revokeObjectURL(old);seq=s.seq;}}}catch(e){if(id!==generation)break;$("state").textContent=e.message;enabled=false;$("screen").hidden=true;$("message").hidden=false;await delay(500);}await delay(65);}
};
