/* Snowballz America 250 — layered fireworks, bunting and eagle */
(()=>{'use strict';
 const root=document.documentElement;
 const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
 let canvas,ctx,raf=0,w=0,h=0,rockets=[],sparks=[],last=0;
 const active=()=>root.dataset.theme==='usa250'||localStorage.getItem('sz.theme')==='usa250'||localStorage.getItem('snowballz.theme')==='usa250';
 function decor(){
  if(!document.querySelector('.usa250-bunting')){
   const b=document.createElementNS('http://www.w3.org/2000/svg','svg');b.setAttribute('class','usa250-bunting');b.setAttribute('viewBox','0 0 1440 70');b.setAttribute('preserveAspectRatio','none');
   b.innerHTML='<path d="M-20 4 Q360 70 720 8 T1480 4" fill="none" stroke="#d7e2f2" stroke-width="2" opacity=".65"/>'+Array.from({length:23},(_,i)=>{const x=-8+i*66;return '<path d="M'+x+' 9 Q'+(x+31)+' 15 '+(x+62)+' 11 L'+(x+52)+' 47 Q'+(x+30)+' 63 '+(x+10)+' 47 Z" fill="'+(i%3===0?'#c83d4e':i%3===1?'#f4f0e8':'#234e83')+'" opacity=".9"/>'+(i%3===1?'<circle cx="'+(x+31)+'" cy="29" r="4" fill="#c83d4e"/>':'<path d="M'+(x+31)+' 20 l2 5 5 0 -4 3 2 5 -5 -3 -4 3 1 -5 -4 -3 5 0z" fill="#fff" opacity=".9"/>')}).join('');
   document.body.appendChild(b);
  }
  if(!document.querySelector('.usa250-eagle')){
   const e=document.createElementNS('http://www.w3.org/2000/svg','svg');e.setAttribute('class','usa250-eagle');e.setAttribute('viewBox','0 0 360 230');e.setAttribute('aria-hidden','true');
   e.innerHTML='<path d="M180 104 C143 45 82 28 12 53 C58 61 77 92 98 125 C63 112 39 120 20 143 C78 132 112 159 153 169 L180 146 L207 169 C248 159 282 132 340 143 C321 120 297 112 262 125 C283 92 302 61 348 53 C278 28 217 45 180 104Z" fill="#e8edf3"/><path d="M180 105 C158 79 137 66 105 62 C131 91 145 116 157 143 L180 161 L203 143 C215 116 229 91 255 62 C223 66 202 79 180 105Z" fill="#9eabb9"/><path d="M155 100 Q180 82 205 100 L199 137 Q180 157 161 137Z" fill="#fff"/><path d="M198 108 L230 117 L202 127Z" fill="#d9a23c"/><circle cx="192" cy="110" r="3" fill="#111827"/><path d="M163 139 L180 174 L197 139 L180 151Z" fill="#d5a13b"/><path d="M169 177 L191 177 L180 193Z" fill="#d9a23c"/>';
   document.body.appendChild(e);
  }
  if(!canvas){canvas=document.createElement('canvas');canvas.id='snowballz-250-fireworks';document.body.prepend(canvas);ctx=canvas.getContext('2d')}
 }
 function size(){if(!canvas)return;const d=Math.min(devicePixelRatio||1,2);w=innerWidth;h=innerHeight;canvas.width=w*d;canvas.height=h*d;ctx.setTransform(d,0,0,d,0,0)}
 function launch(){const x=w*(.12+Math.random()*.76),y=h*(.12+Math.random()*.38);rockets.push({x:x+(Math.random()-.5)*w*.16,y:h+10,tx:x,ty:y,v:4+Math.random()*3,hue:[0,4,210,42][Math.floor(Math.random()*4)]})}
 function burst(r){const n=54+Math.floor(Math.random()*55),hue=r.hue;for(let i=0;i<n;i++){const a=Math.PI*2*i/n,sp=1.1+Math.random()*4.2;sparks.push({x:r.x,y:r.y,vx:Math.cos(a)*sp,vy:Math.sin(a)*sp,life:48+Math.random()*35,max:83,hue:hue,size:.8+Math.random()*2.2})}}
 function frame(t){if(!active()||document.hidden){raf=0;return}ctx.clearRect(0,0,w,h);
  if(t-last>650+Math.random()*650){launch();last=t}
  for(let i=rockets.length-1;i>=0;i--){const r=rockets[i],dx=r.tx-r.x,dy=r.ty-r.y,dist=Math.hypot(dx,dy);r.x+=dx/dist*r.v;r.y+=dy/dist*r.v;ctx.beginPath();ctx.moveTo(r.x,r.y+15);ctx.lineTo(r.x,r.y);ctx.strokeStyle='rgba(255,224,171,.9)';ctx.lineWidth=2;ctx.shadowBlur=12;ctx.shadowColor='#ffcf8a';ctx.stroke();if(dist<r.v+3){burst(r);rockets.splice(i,1)}}
  for(let i=sparks.length-1;i>=0;i--){const p=sparks[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.035;p.vx*=.988;p.vy*=.988;p.life--;const a=Math.max(0,p.life/p.max);ctx.globalAlpha=a;ctx.fillStyle='hsl('+p.hue+' 90% '+(p.hue===0?68:75)+'%)';ctx.shadowBlur=9;ctx.shadowColor=ctx.fillStyle;ctx.beginPath();ctx.arc(p.x,p.y,p.size*a,0,Math.PI*2);ctx.fill();if(p.life<=0)sparks.splice(i,1)}
  ctx.globalAlpha=1;ctx.shadowBlur=0;raf=requestAnimationFrame(frame)
 }
 function sync(){if(active()){root.dataset.theme='usa250';decor();size();if(!reduce&&!document.hidden&&!raf)raf=requestAnimationFrame(frame)}else{if(raf)cancelAnimationFrame(raf);raf=0;if(ctx)ctx.clearRect(0,0,w,h);document.querySelectorAll('.usa250-bunting,.usa250-eagle').forEach(x=>x.remove())}}
 addEventListener('resize',size,{passive:true});document.addEventListener('visibilitychange',sync);new MutationObserver(sync).observe(root,{attributes:true,attributeFilter:['data-theme']});sync();
})();