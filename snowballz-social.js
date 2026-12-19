(function(){
  'use strict';
  if (window.__snowballzCommunityNavReady) return;
  window.__snowballzCommunityNavReady = true;
  var $ = function(id){return document.getElementById(id);};
  var sidebar = $('sidebar');
  if (!sidebar) return;
  var style = document.createElement('style');
  style.textContent = `
    .sz-community-wrap{position:relative;margin-bottom:.2rem}
    .sz-community-trigger{display:flex;align-items:center;gap:.55rem;width:100%;padding:.46rem .62rem;border:1px solid rgba(255,255,255,.07);border-radius:10px;background:rgba(255,255,255,.035);color:#cbd5e1;font:inherit;font-size:.84rem;text-align:left;cursor:pointer}
    .sz-community-trigger:hover,.sz-community-trigger[aria-expanded=true]{background:rgba(255,255,255,.085);color:#fff;border-color:rgba(90,162,255,.3)}
    .sz-community-trigger .sz-label{flex:1}.sz-community-trigger svg{width:17px;height:17px;flex:none}
    .sz-community-menu{display:none;flex-direction:column;gap:3px;margin:5px 0 0 10px;padding:5px;border-left:2px solid rgba(90,162,255,.25)}
    .sz-community-wrap.open .sz-community-menu{display:flex}
    .sz-community-item{display:flex;align-items:center;gap:9px;width:100%;padding:9px 10px;border:0;border-radius:8px;background:transparent;color:#9ba9bd;text-align:left;font:inherit;font-size:.8rem;cursor:pointer}
    .sz-community-item:hover{background:rgba(90,162,255,.12);color:#fff}
    body.sidebar-collapsed .sz-community-trigger{width:2.4rem;height:2.4rem;margin:auto;padding:0;justify-content:center}
    body.sidebar-collapsed .sz-community-trigger .sz-label,body.sidebar-collapsed .sz-community-trigger .sz-chevron,body.sidebar-collapsed .sz-community-menu{display:none}
    #sz-leaderboard-overlay{position:fixed;inset:0;z-index:10050;background:rgba(1,4,10,.78);backdrop-filter:blur(10px);display:grid;place-items:center;padding:18px}
    #sz-leaderboard-overlay[hidden]{display:none}
    .sz-lb-panel{width:min(720px,100%);max-height:min(82vh,760px);display:flex;flex-direction:column;background:#0b111c;border:1px solid rgba(148,163,184,.18);border-radius:17px;box-shadow:0 30px 90px #000a;overflow:hidden}
    .sz-lb-head{display:flex;align-items:center;justify-content:space-between;padding:19px 21px;border-bottom:1px solid rgba(148,163,184,.12)}
    .sz-lb-head h2{margin:0;font-size:18px;color:#f1f5f9}.sz-lb-sub{font-size:12px;color:#718096;margin-top:3px}
    .sz-lb-tabs{display:flex;gap:5px;margin-top:10px}.sz-lb-tab{border:1px solid #263246;border-radius:7px;background:#101827;color:#8292a8;padding:5px 10px;font:inherit;font-size:11px;cursor:pointer}.sz-lb-tab.active{background:rgba(90,162,255,.15);border-color:#4777a9;color:#d7eaff}
    .sz-lb-close{width:32px;height:32px;border-radius:9px;border:1px solid #263246;background:#121b2a;color:#aab6c8;font-size:20px;cursor:pointer}
    .sz-lb-content{overflow:auto;padding:12px 20px 22px}
    .sz-lb-row{display:grid;grid-template-columns:42px minmax(0,1fr) 100px 70px;gap:12px;align-items:center;padding:12px 10px;border-bottom:1px solid rgba(148,163,184,.08)}
    .sz-lb-rank{font:600 13px 'JetBrains Mono',monospace;color:#8da1ba}.sz-lb-user{font-weight:600;color:#e5edf8}.sz-lb-name{font-size:11px;color:#708097}
    .sz-lb-hours{text-align:right;font:600 13px 'JetBrains Mono',monospace;color:#a8d5ff}.sz-lb-games{text-align:right;font-size:11px;color:#8090a5}
    .sz-lb-loading,.sz-lb-empty{padding:44px 16px;text-align:center;color:#8fa0b6}
    .sz-lb-spinner{width:23px;height:23px;border:2px solid rgba(148,163,184,.22);border-top-color:#7cb5ff;border-radius:50%;animation:sz-spin .8s linear infinite;margin:0 auto 12px}
    @keyframes sz-spin{to{transform:rotate(360deg)}}
    #sz-site-loader{position:fixed;left:0;right:0;top:0;height:2px;z-index:11000;pointer-events:none;background:linear-gradient(90deg,#5aa2ff,#9de4ca);transform:scaleX(0);transform-origin:left;opacity:0;transition:transform .25s ease,opacity .2s ease}
    #sz-site-loader.active{opacity:1;transform:scaleX(.72)}#sz-site-loader.done{transform:scaleX(1);opacity:0}
    @media(max-width:520px){.sz-lb-row{grid-template-columns:32px minmax(0,1fr) 82px;gap:8px}.sz-lb-games{display:none}.sz-lb-content{padding:8px 12px 16px}}
  `;
  document.head.appendChild(style);
  var loader=document.createElement('div');loader.id='sz-site-loader';document.body.appendChild(loader);
  var menu=document.createElement('div');menu.className='sz-community-wrap';
  menu.innerHTML='<button class="sz-community-trigger" type="button" aria-expanded="false" aria-controls="sz-community-menu"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="9" cy="8" r="3.2"/><circle cx="17" cy="9" r="2.4"/><path d="M3 20c.4-3.4 2.4-5.2 6-5.2s5.7 1.8 6 5.2M15 15c3.5-.3 5.3 1.4 5.8 4.4"/></svg><span class="sz-label">Community</span><svg class="sz-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="m7 10 5 5 5-5"/></svg></button><div class="sz-community-menu" id="sz-community-menu"><button class="sz-community-item" data-community="chat">☷ <span>Friends &amp; Chat</span></button><button class="sz-community-item" data-community="leaderboard">♛ <span>Leaderboards</span></button><button class="sz-community-item" data-community="ai">✦ <span>Snowballz AI</span></button></div>';
  var oldChat=$('sb-chat-btn'),oldAi=$('ai-coming-soon-btn');
  var menuAnchor=oldChat||$('sb-music-btn');
  if(menuAnchor&&menuAnchor.parentNode)menuAnchor.parentNode.insertBefore(menu,menuAnchor);
  if(oldChat)oldChat.style.display='';
  if(oldAi)oldAi.style.display='none';
  var trigger=menu.querySelector('.sz-community-trigger');
  trigger.addEventListener('click',function(){var open=menu.classList.toggle('open');trigger.setAttribute('aria-expanded',open?'true':'false');});
  menu.addEventListener('click',function(ev){
    var item=ev.target.closest('[data-community]');if(!item)return;
    var action=item.getAttribute('data-community');menu.classList.remove('open');trigger.setAttribute('aria-expanded','false');
    if(action==='chat'&&oldChat){oldChat.click();setTimeout(function(){var dm=$('chat-tab-dms');if(dm)dm.click();},80);}
    if(action==='ai'&&oldAi)oldAi.click();
    if(action==='leaderboard')openLeaderboard();
  });
  document.addEventListener('click',function(ev){if(!menu.contains(ev.target)){menu.classList.remove('open');trigger.setAttribute('aria-expanded','false');}});
  if(oldChat&&window.MutationObserver){new MutationObserver(function(){var badge=oldChat.querySelector('#chat-unread-corner-badge');trigger.classList.toggle('has-unread',oldChat.classList.contains('chat-has-attention'));var existing=trigger.querySelector('.sz-chat-dot');if(badge&&!existing){existing=document.createElement('i');existing.className='sz-chat-dot';existing.style.cssText='width:7px;height:7px;border-radius:50%;background:#ef4444;margin-left:auto';trigger.appendChild(existing);}if(!badge&&existing)existing.remove();}).observe(oldChat,{attributes:true,childList:true,subtree:true});}
  var broadcastScript=document.createElement('script');broadcastScript.src='./snowballz-broadcast.js';document.body.appendChild(broadcastScript);
  var overlay=document.createElement('div');overlay.id='sz-leaderboard-overlay';overlay.hidden=true;
  overlay.innerHTML='<section class="sz-lb-panel" role="dialog" aria-modal="true" aria-labelledby="sz-lb-title"><header class="sz-lb-head"><div><h2 id="sz-lb-title">Snowballz Leaderboards</h2><div class="sz-lb-sub">Top players by tracked playtime</div><div class="sz-lb-tabs"><button class="sz-lb-tab active" data-lb-period="playtime" type="button">All time</button><button class="sz-lb-tab" data-lb-period="weekly" type="button">This week</button></div></div><button class="sz-lb-close" type="button" aria-label="Close">×</button></header><div class="sz-lb-content" id="sz-lb-content"><div class="sz-lb-loading"><div class="sz-lb-spinner"></div>Loading leaderboard…</div></div></section>';
  document.body.appendChild(overlay);
  function duration(seconds){var s=Math.max(0,Number(seconds)||0);var h=Math.floor(s/3600),m=Math.floor((s%3600)/60);return h+'h '+m+'m';}
  async function openLeaderboard(period){
    period=period==='weekly'?'weekly':'playtime';
    overlay.hidden=false;var content=$('sz-lb-content');
    overlay.querySelectorAll('[data-lb-period]').forEach(function(btn){btn.classList.toggle('active',btn.getAttribute('data-lb-period')===period);});
    content.innerHTML='<div class="sz-lb-loading"><div class="sz-lb-spinner"></div>Loading leaderboard…</div>';
    try{
      if(!window.snowballzCloudChat)throw new Error('Cloud services are still starting. Try again in a moment.');
      var result=await window.snowballzCloudChat.api('/api/leaderboards/'+period,'GET');
      var rows=result.entries||[];
      if(!rows.length){content.innerHTML='<div class="sz-lb-empty">No playtime has been recorded for '+(period==='weekly'?'this week':'all time')+' yet.</div>';return;}
      content.innerHTML=rows.map(function(row){return '<div class="sz-lb-row"><div class="sz-lb-rank">#'+Number(row.rank)+'</div><div><div class="sz-lb-user">@'+escapeHtml(row.username)+'</div><div class="sz-lb-name">'+escapeHtml(row.displayName||'Snowballz player')+'</div></div><div class="sz-lb-hours">'+duration(row.totalSeconds)+'</div><div class="sz-lb-games">'+Number(row.gamesPlayed)+' games</div></div>';}).join('');
    }catch(err){content.innerHTML='<div class="sz-lb-empty">'+escapeHtml(err.message||'Could not load leaderboard.')+'</div>';}
  }
  overlay.querySelectorAll('[data-lb-period]').forEach(function(btn){btn.addEventListener('click',function(){openLeaderboard(btn.getAttribute('data-lb-period'));});});
  function escapeHtml(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  overlay.querySelector('.sz-lb-close').addEventListener('click',function(){overlay.hidden=true;});
  overlay.addEventListener('click',function(ev){if(ev.target===overlay)overlay.hidden=true;});
  document.addEventListener('keydown',function(ev){if(ev.key==='Escape')overlay.hidden=true;});
  window.snowballzOpenLeaderboard=openLeaderboard;
})();