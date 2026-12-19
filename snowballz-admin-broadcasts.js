/* Admin-only composer for server announcements and scheduled events. */
(function(){
  'use strict';
  var URL='https://ltmdfhcbldhyahmranzy.supabase.co';
  var KEY='sb_publishable_9winJmIn8HtwCNBmMgr8IA__5kGpc-e';
  var db=window.supabase.createClient(URL,KEY,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
  var $=function(id){return document.getElementById(id);};
  var status=$('broadcast-status');
  function say(message,error){status.textContent=message||'';status.classList.toggle('error',!!error);}
  function esc(v){return String(v==null?'':v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function date(v){return v?new Date(v).toLocaleString():'—';}
  async function requireAdmin(){
    var s=await db.auth.getSession();if(s.error)throw s.error;
    if(!s.data.session)throw new Error('Sign in as King first.');
    var p=await db.from('profiles').select('username').eq('id',s.data.session.user.id).maybeSingle();
    if(p.error)throw p.error;
    if(!p.data||String(p.data.username).toLowerCase()!=='king')throw new Error('Only the King account can manage server-wide posts.');
    var check=await db.rpc('snowballz_is_admin');if(check.error)throw check.error;if(check.data!==true)throw new Error('Supabase did not verify admin access.');
    return s.data.session.user;
  }
  async function loadPosts(){
    var [a,e]=await Promise.all([
      db.from('snowballz_announcements').select('id,title,message,is_active,created_at').order('created_at',{ascending:false}).limit(20),
      db.from('snowballz_events').select('id,title,description,starts_at,ends_at,is_active,created_at').order('starts_at',{ascending:false}).limit(30)
    ]);
    if(a.error)throw a.error;if(e.error)throw e.error;
    $('announcement-list').innerHTML=(a.data||[]).map(function(x){return '<article class="message"><div class="message-top"><b>'+esc(x.title)+'</b><button class="danger" data-announcement-delete="'+esc(x.id)+'">Delete</button></div><p>'+esc(x.message)+'</p><small class="muted">'+(x.is_active?'Active':'Inactive')+' · '+esc(date(x.created_at))+'</small></article>';}).join('')||'<div class="empty">No announcements yet.</div>';
    $('event-list').innerHTML=(e.data||[]).map(function(x){return '<article class="message"><div class="message-top"><b>'+esc(x.title)+'</b><button class="danger" data-event-delete="'+esc(x.id)+'">Delete</button></div><p>'+esc(x.description)+'</p><small class="muted">'+(x.is_active?'Enabled':'Disabled')+' · '+esc(date(x.starts_at))+' → '+esc(date(x.ends_at))+'</small></article>';}).join('')||'<div class="empty">No events scheduled.</div>';
    document.querySelectorAll('[data-announcement-delete]').forEach(function(b){b.addEventListener('click',async function(){b.disabled=true;try{var r=await db.from('snowballz_announcements').delete().eq('id',b.dataset.announcementDelete);if(r.error)throw r.error;await loadPosts();say('Announcement deleted.',false);}catch(err){say(err.message,true);b.disabled=false;}});});
    document.querySelectorAll('[data-event-delete]').forEach(function(b){b.addEventListener('click',async function(){b.disabled=true;try{var r=await db.from('snowballz_events').delete().eq('id',b.dataset.eventDelete);if(r.error)throw r.error;await loadPosts();say('Event deleted.',false);}catch(err){say(err.message,true);b.disabled=false;}});});
  }
  $('announcement-form').addEventListener('submit',async function(ev){
    ev.preventDefault();var btn=$('announcement-submit');btn.disabled=true;
    try{var user=await requireAdmin();var title=$('announcement-title').value.trim(),message=$('announcement-message').value.trim();if(!title||!message)throw new Error('Enter an announcement title and message.');
      var off=await db.from('snowballz_announcements').update({is_active:false}).eq('is_active',true);if(off.error)throw off.error;
      var r=await db.from('snowballz_announcements').insert({title:title,message:message,created_by:user.id,is_active:true});if(r.error)throw r.error;
      $('announcement-form').reset();await loadPosts();say('Announcement published to all Snowballz users.',false);
    }catch(err){say(err.message||'Could not publish announcement.',true);}finally{btn.disabled=false;}
  });
  $('event-form').addEventListener('submit',async function(ev){
    ev.preventDefault();var btn=$('event-submit');btn.disabled=true;
    try{var user=await requireAdmin();var title=$('event-title').value.trim(),description=$('event-description').value.trim(),start=new Date($('event-start').value),end=new Date($('event-end').value);
      if(!title||!description||!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start)throw new Error('Enter a title, description, and valid start/end dates.');
      var r=await db.from('snowballz_events').insert({title:title,description:description,starts_at:start.toISOString(),ends_at:end.toISOString(),created_by:user.id,is_active:true});if(r.error)throw r.error;
      $('event-form').reset();await loadPosts();say('Event scheduled for all Snowballz users.',false);
    }catch(err){say(err.message||'Could not create event.',true);}finally{btn.disabled=false;}
  });
  db.auth.getSession().then(async function(r){if(r.error)throw r.error;await requireAdmin();await loadPosts();say('Server announcements and events are ready.',false);}).catch(function(err){say(err.message||'Admin verification failed.',true);});
})();
