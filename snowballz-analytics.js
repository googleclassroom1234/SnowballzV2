(function(){
  'use strict';
  var URL='https://ltmdfhcbldhyahmranzy.supabase.co';
  var KEY='sb_publishable_9winJmIn8HtwCNBmMgr8IA__5kGpc-e';
  try{
    var id=localStorage.getItem('snowballz.visitor_id');
    if(!id){id=window.crypto&&crypto.randomUUID?crypto.randomUUID():'v-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);localStorage.setItem('snowballz.visitor_id',id);}
    var host='';try{host=document.referrer?new URL(document.referrer).hostname:'';}catch(e){}
    fetch(URL+'/rest/v1/snowballz_visits',{method:'POST',headers:{apikey:KEY,Authorization:'Bearer '+KEY,'Content-Type':'application/json',Prefer:'return=minimal'},body:JSON.stringify({visitor_id:id,path:String(location.pathname||'/').slice(0,300),referrer_host:host.slice(0,180)})}).catch(function(e){console.warn('[Snowballz analytics] Visit not recorded:',e);});
  }catch(e){console.warn('[Snowballz analytics] Visit tracking unavailable:',e);}
})();