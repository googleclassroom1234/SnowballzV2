/* Snowballz server-wide announcements and scheduled events */
(function () {
  'use strict';
  if (window.__snowballzBroadcastReady) return;
  window.__snowballzBroadcastReady = true;
  var db = window.snowballzSupabase;
  if (!db) { console.warn('[Snowballz] Broadcasts unavailable: Supabase client not ready.'); return; }

  var style = document.createElement('style');
  style.textContent = `
    #sz-broadcast-overlay{position:fixed;inset:0;z-index:2147482000;display:grid;place-items:center;padding:18px;background:rgba(2,6,12,.78);backdrop-filter:blur(9px)}
    #sz-broadcast-overlay[hidden]{display:none}
    .sz-broadcast-card{width:min(480px,100%);background:#111923;border:1px solid rgba(148,163,184,.24);border-radius:20px;box-shadow:0 28px 90px #000b;color:#edf4ff;overflow:hidden}
    .sz-broadcast-top{padding:18px 20px 10px;display:flex;align-items:center;gap:10px;color:#9bcaff;font-size:11px;font-weight:800;letter-spacing:.12em;text-transform:uppercase}
    .sz-broadcast-content{padding:4px 22px 20px}.sz-broadcast-content h2{font-size:23px;line-height:1.2;margin:7px 0 10px;letter-spacing:-.03em}
    .sz-broadcast-content p{white-space:pre-wrap;overflow-wrap:anywhere;color:#b9c7d9;line-height:1.65;margin:0}
    .sz-broadcast-foot{display:flex;justify-content:flex-end;padding:0 20px 20px}
    .sz-broadcast-close{border:0;border-radius:10px;background:#8cc7ff;color:#071321;font-weight:800;padding:10px 18px;cursor:pointer}
    .sz-broadcast-mark{width:8px;height:8px;border-radius:50%;background:#79baff;box-shadow:0 0 14px #79baff}
    `;
  document.head.appendChild(style);
  var overlay = document.createElement('div');
  overlay.id = 'sz-broadcast-overlay';
  overlay.hidden = true;
  overlay.innerHTML = '<section class="sz-broadcast-card" role="dialog" aria-modal="true" aria-labelledby="sz-broadcast-title"><div class="sz-broadcast-top"><i class="sz-broadcast-mark"></i><span id="sz-broadcast-kind">Server announcement</span></div><div class="sz-broadcast-content"><h2 id="sz-broadcast-title"></h2><p id="sz-broadcast-message"></p></div><div class="sz-broadcast-foot"><button type="button" class="sz-broadcast-close" id="sz-broadcast-dismiss">Got it</button></div></section>';
  document.body.appendChild(overlay);
  var titleEl=overlay.querySelector('#sz-broadcast-title');
  var messageEl=overlay.querySelector('#sz-broadcast-message');
  var kindEl=overlay.querySelector('#sz-broadcast-kind');
  var activeKey='';
  function dismiss(){
    if(activeKey){try{localStorage.setItem('sz.broadcast.dismissed.'+activeKey,'1');}catch(e){}}
    overlay.hidden=true;activeKey='';
  }
  overlay.querySelector('#sz-broadcast-dismiss').addEventListener('click',dismiss);
  overlay.addEventListener('click',function(e){if(e.target===overlay)dismiss();});
  document.addEventListener('keydown',function(e){if(e.key==='Escape'&&!overlay.hidden)dismiss();});
  function show(kind,row){
    if(!row||!row.id)return;
    var key=kind+':'+row.id;
    try{if(localStorage.getItem('sz.broadcast.dismissed.'+key)==='1')return;}catch(e){}
    activeKey=key;kindEl.textContent=kind==='event'?'Snowballz event':'Server announcement';
    titleEl.textContent=row.title||'Snowballz update';
    messageEl.textContent=row.message||row.description||'';
    overlay.hidden=false;
  }
  var lastAnnouncement='',lastEvent='';
  async function refresh(){
    try{
      var now=new Date().toISOString();
      var [a,e]=await Promise.all([
        db.from('snowballz_announcements').select('id,title,message,created_at').eq('is_active',true).order('created_at',{ascending:false}).limit(1),
        db.from('snowballz_events').select('id,title,description,starts_at,ends_at').eq('is_active',true).lte('starts_at',now).gte('ends_at',now).order('starts_at',{ascending:true}).limit(1)
      ]);
      if(a.error)throw a.error;if(e.error)throw e.error;
      var announcement=a.data&&a.data[0],event=e.data&&e.data[0];
      if(announcement&&announcement.id!==lastAnnouncement){lastAnnouncement=announcement.id;show('announcement',announcement);}
      if(event&&event.id!==lastEvent){lastEvent=event.id;show('event',event);}
    }catch(err){console.warn('[Snowballz] Could not load server announcements/events:',err.message||err);}
  }
  refresh();
  var channel=db.channel('snowballz-server-broadcasts')
    .on('postgres_changes',{event:'*',schema:'public',table:'snowballz_announcements'},refresh)
    .on('postgres_changes',{event:'*',schema:'public',table:'snowballz_events'},refresh)
    .subscribe();
  window.addEventListener('beforeunload',function(){try{db.removeChannel(channel);}catch(e){}});
})();
