/* Snowballz Supabase accounts + game cloud saves
 * Uses Supabase Auth with an internal username alias; no real email is collected.
 * Cloud saves support same-origin games that store progress in localStorage.
 */
(function () {
  'use strict';
  var CFG = {
    url: 'https://ltmdfhcbldhyahmranzy.supabase.co',
    key: 'sb_publishable_9winJmIn8HtwCNBmMgr8IA__5kGpc-e',
    aliasDomain: 'googleclassroom1234.github.io',
    saveSlot: 'default',
    saveEveryMs: 12000
  };
  if (!window.supabase || !window.supabase.createClient) {
    console.error('[Snowballz] Supabase SDK did not load.');
    return;
  }
  var client = window.supabase.createClient(CFG.url, CFG.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  });
  window.snowballzSupabase = client;

  var user = null;
  var authAccount = null;
  var profile = null;
  var activeGame = null;
  var baseline = null;
  var saveTimer = null;
  var saveBusy = false;
  var savePromise = null;
  var lastLocalSaveSignature = '';
  var lastSaveSignature = '';
  var localProfileKey = 'snowballz.cloud_profile_extras.v1';

  function usernameAlias(name) {
    return String(name || '').trim().toLowerCase() + '@' + CFG.aliasDomain;
  }
  function validUsername(name) {
    return /^[a-zA-Z0-9_]{3,32}$/.test(name);
  }
  function extrasFor(id) {
    try {
      var all = JSON.parse(localStorage.getItem(localProfileKey) || '{}');
      return all[id] && typeof all[id] === 'object' ? all[id] : {};
    } catch (e) { return {}; }
  }
  function saveExtras(id, value) {
    try {
      var all = JSON.parse(localStorage.getItem(localProfileKey) || '{}');
      all[id] = value;
      localStorage.setItem(localProfileKey, JSON.stringify(all));
    } catch (e) {}
  }
  function makeProfile(row) {
    var extra = extrasFor(row.id);
    var cloudExtra = authAccount && authAccount.user_metadata && authAccount.user_metadata.snowballz_profile || {};
    return {
      id: row.id,
      badges: Array.isArray(row.badges) ? row.badges : [],
      name: row.display_name || row.username,
      username: row.username,
      avatar: cloudExtra.avatar || extra.avatar || 'letter',
      bio: row.bio || '',
      themeColor: cloudExtra.themeColor || extra.themeColor || '#5aa2ff',
      preferences: JSON.stringify(cloudExtra.preferences || extra.preferences || (row.avatar_url ? { profilePicture: row.avatar_url } : {})),
      shortcuts: JSON.stringify(cloudExtra.shortcuts || extra.shortcuts || []),
      isDefault: true
    };
  }
  function setUser(row, authUser) {
    user = row || null;
    authAccount = authUser || null;
    profile = row ? makeProfile(row) : null;
    window.snowballzCloudUser = user;
    window.snowballzCloudProfile = profile;
    var signedOut = document.getElementById('view-signed-out');
    var signedIn = document.getElementById('view-signed-in');
    var name = document.getElementById('member-display-name');
    var uname = document.getElementById('member-username');
    var buttonName = document.getElementById('prof-btn-name');
    var avatar = document.getElementById('member-avatar');
    var roleBadge = document.getElementById('member-role-badge');
    var badgePreview = document.getElementById('member-badges-preview');
    var assignedBadges = user && Array.isArray(row.badges) ? row.badges : [];
    if (signedOut) signedOut.hidden = !!user;
    if (signedIn) signedIn.hidden = !user;
    if (name) name.textContent = user ? (row.display_name || row.username) : '';
    if (uname) uname.textContent = user ? '@' + row.username : '';
    if (buttonName) buttonName.textContent = user ? (row.display_name || row.username) : 'Sign In';
    if (avatar) avatar.textContent = user ? row.username.charAt(0).toUpperCase() : '';
    // Render Supabase-assigned badges directly; the legacy profile cache does not own these.
    if (roleBadge) {
      roleBadge.innerHTML = '';
      if (assignedBadges.length && typeof window.snowballzRenderRoleBadgesHtml === 'function') {
        roleBadge.innerHTML = window.snowballzRenderRoleBadgesHtml(assignedBadges.map(function (b) { return b.label || b.id; }), false, false);
      } else if (assignedBadges.length) {
        assignedBadges.forEach(function (badge) {
          var pill = document.createElement('span');
          pill.className = 'prof-role-badge custom';
          pill.textContent = badge.label || badge.id || 'Badge';
          pill.style.border = '1px solid ' + (badge.color || '#75b7ff');
          pill.style.color = badge.color || '#75b7ff';
          roleBadge.appendChild(pill);
        });
      } else if (!assignedBadges.length && user) {
        var memberPill = document.createElement('span');
        memberPill.className = 'prof-role-badge user';
        memberPill.textContent = 'snowballz User';
        roleBadge.appendChild(memberPill);
      }
    }
    if (badgePreview) {
      badgePreview.innerHTML = '';
      assignedBadges.forEach(function (badge) {
        var chip = document.createElement('span');
        chip.className = 'prof-badge-chip';
        chip.style.borderColor = badge.color || '#75b7ff';
        chip.style.color = badge.color || '#75b7ff';
        chip.textContent = badge.label || badge.id || 'Badge';
        badgePreview.appendChild(chip);
      });
    }
    try {
      window.dispatchEvent(new CustomEvent('snowballz-auth-changed', { detail: { user: user } }));
    } catch (e) {}
  }
  async function fetchProfile(authUser) {
    var result = await client.from('profiles')
      .select('id,username,display_name,avatar_url,bio,created_at,updated_at,is_banned')
      .eq('id', authUser.id).maybeSingle();
    if (result.error) throw result.error;
    if (!result.data) throw new Error('Your account profile was not created. Run the Snowballz Supabase setup SQL first.');
    var badgeRows = await client.from('snowballz_user_badges').select('badge_key,snowballz_badge_catalog(label,category,color)').eq('user_id', authUser.id);
    if (badgeRows.error) throw badgeRows.error;
    result.data.badges = (badgeRows.data || []).map(function (item) {
      var meta = item.snowballz_badge_catalog || {};
      return { id: item.badge_key, label: meta.label || item.badge_key, description: meta.category || '', icon: item.badge_key, color: meta.color || '#75b7ff', unlocked: true };
    });
    if (result.data.is_banned) {
      setUser(null);
      client.auth.signOut().catch(function () {});
      throw new Error('This account is unavailable.');
    }
    setUser(result.data, authUser);
    return result.data;
  }
  function setStatus(message, isError) {
    var el = document.getElementById('auth-err');
    if (el) {
      el.textContent = message || '';
      el.style.color = isError ? '#ff6b78' : '#78dba1';
    }
  }
  function setBusy(busy, label) {
    var btn = document.getElementById('auth-submit-btn');
    if (btn) {
      btn.disabled = !!busy;
      btn.textContent = label || (busy ? 'Please wait…' : 'Sign In');
    }
  }
  function setMode(mode) {
    var signup = mode === 'signup';
    var wrap = document.getElementById('auth-email-wrap');
    var label = document.getElementById('auth-user-label');
    var input = document.getElementById('auth-username');
    var password = document.getElementById('auth-password');
    if (wrap) wrap.hidden = true;
    var email = document.getElementById('auth-email');
    if (email) { email.required = false; email.disabled = true; }
    if (label) label.textContent = signup ? 'Choose Username' : 'Username';
    if (input) input.placeholder = signup ? 'Choose a username (3–32 characters)' : 'Enter your username';
    if (password) {
      password.placeholder = signup ? 'Create a password (6+ characters)' : 'Enter your password';
      password.autocomplete = signup ? 'new-password' : 'current-password';
      password.minLength = 6;
    }
    var login = document.getElementById('tab-login-btn');
    var create = document.getElementById('tab-signup-btn');
    if (login) login.classList.toggle('on', !signup);
    if (create) create.classList.toggle('on', signup);
    var btn = document.getElementById('auth-submit-btn');
    if (btn) btn.textContent = signup ? 'Create Account & Save Data' : 'Sign In';
    setStatus('', false);
  }
  async function submitAuth(ev) {
    ev.preventDefault();
    ev.stopImmediatePropagation();
    var usernameEl = document.getElementById('auth-username');
    var passwordEl = document.getElementById('auth-password');
    var username = (usernameEl && usernameEl.value || '').trim();
    var password = passwordEl && passwordEl.value || '';
    var signup = !!(document.getElementById('tab-signup-btn') && document.getElementById('tab-signup-btn').classList.contains('on'));
    if (!validUsername(username)) {
      setStatus('Use 3–32 letters, numbers, or underscores for your username.', true);
      if (usernameEl) usernameEl.focus();
      return;
    }
    if (password.length < 6) {
      setStatus('Password must be at least 6 characters.', true);
      if (passwordEl) passwordEl.focus();
      return;
    }
    setBusy(true, signup ? 'Creating account…' : 'Signing in…');
    setStatus('', false);
    try {
      var authResult;
      if (signup) {
        authResult = await client.auth.signUp({
          email: usernameAlias(username),
          password: password,
          options: { data: { username: username.toLowerCase(), display_name: username } }
        });
      } else {
        authResult = await client.auth.signInWithPassword({
          email: usernameAlias(username),
          password: password
        });
      }
      if (authResult.error) throw authResult.error;
      if (!authResult.data || !authResult.data.user) throw new Error('Supabase did not return an account.');
      if (!authResult.data.session) {
        throw new Error('Account created, but Supabase is still requiring email confirmation. Turn off Confirm email in Supabase Auth settings, then sign in.');
      }
      await fetchProfile(authResult.data.user);
      if (usernameEl) usernameEl.value = '';
      if (passwordEl) passwordEl.value = '';
      var modal = document.getElementById('profiles-modal');
      if (modal) modal.hidden = true;
      if (signup) {
        var welcome = document.getElementById('welcome-modal');
        if (welcome) welcome.hidden = false;
      }
      setStatus('', false);
      await loadCloudSaveIfGameOpen();
    } catch (err) {
      setStatus(err && err.message ? err.message : 'Could not sign in. Please try again.', true);
    } finally {
      setBusy(false, signup ? 'Create Account & Save Data' : 'Sign In');
    }
  }
  async function refreshAuth() {
    var result = await client.auth.getSession();
    if (result.error) throw result.error;
    var authUser = result.data && result.data.session && result.data.session.user;
    if (!authUser) { setUser(null); return null; }
    return await fetchProfile(authUser);
  }
  async function signOut() {
    await stopSaveLoop();
    await client.auth.signOut();
    setUser(null);
  }
  var form = document.getElementById('auth-form');
  if (form) form.addEventListener('submit', submitAuth, true);
  var loginTab = document.getElementById('tab-login-btn');
  var signupTab = document.getElementById('tab-signup-btn');
  if (loginTab) loginTab.addEventListener('click', function () { setMode('login'); });
  if (signupTab) signupTab.addEventListener('click', function () { setMode('signup'); });
  var logout = document.getElementById('auth-logout-btn');
  if (logout) logout.addEventListener('click', function (ev) {
    ev.preventDefault();
    signOut().catch(function (e) { console.error('[Snowballz] Sign out failed', e); });
  }, true);

  function isSnowballzStorageKey(key) {
    return !key || key.indexOf('snowballz') === 0 || key.indexOf('sz.') === 0 || key.indexOf('sz_') === 0;
  }
  function localSnapshot() {
    var values = {};
    try {
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (isSnowballzStorageKey(key)) continue;
        values[key] = localStorage.getItem(key);
      }
    } catch (e) {
      console.warn('[Snowballz saves] Could not read browser storage:', e.message || e);
    }
    return values;
  }
  function localSaveKey(gameId) {
    return 'snowballz.game_save.local.v2.' + encodeURIComponent(String(gameId));
  }
  function readLocalGameSave(gameId) {
    try {
      var raw = localStorage.getItem(localSaveKey(gameId));
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      return parsed && parsed.version === 2 && parsed.values && typeof parsed.values === 'object' ? parsed : null;
    } catch (e) { return null; }
  }
  function writeLocalGameSave(gameId, values) {
    try {
      localStorage.setItem(localSaveKey(gameId), JSON.stringify({
        version: 2,
        values: values,
        updated_at: new Date().toISOString()
      }));
      return true;
    } catch (e) {
      console.warn('[Snowballz saves] Local save could not be written:', e.message || e);
      return false;
    }
  }
  function applyGameSnapshot(values) {
    try {
      var keys = [];
      for (var i = 0; i < localStorage.length; i++) {
        var key = localStorage.key(i);
        if (!isSnowballzStorageKey(key)) keys.push(key);
      }
      keys.forEach(function (key) { localStorage.removeItem(key); });
      Object.keys(values || {}).forEach(function (key) {
        if (!isSnowballzStorageKey(key) && typeof values[key] === 'string') {
          localStorage.setItem(key, values[key]);
        }
      });
    } catch (e) {
      console.warn('[Snowballz saves] Could not restore browser storage:', e.message || e);
    }
  }
  async function loadCloudSave(gameId) {
    if (!user || !gameId) return null;
    var result = await client.from('game_saves').select('save_data,updated_at')
      .eq('user_id', user.id).eq('game_id', String(gameId)).eq('save_slot', CFG.saveSlot).maybeSingle();
    if (result.error) throw result.error;
    return result.data || null;
  }
  async function restoreCloudSave(gameId) {
    if (!gameId) return false;
    var values = null;
    try {
      var row = user ? await loadCloudSave(gameId) : null;
      var data = row && row.save_data;
      if (data && data.version === 2 && data.values && typeof data.values === 'object') {
        values = data.values;
      } else if (data && data.version === 1 && data.values && typeof data.values === 'object') {
        // Backward compatibility with the old delta-based save format.
        values = Object.assign({}, data.values);
        (data.removed || []).forEach(function (key) { delete values[key]; });
      }
    } catch (e) {
      console.warn('[Snowballz saves] Cloud restore unavailable; checking local backup:', e.message || e);
    }
    if (!values) {
      var localSave = readLocalGameSave(gameId);
      if (localSave) values = localSave.values;
    }
    applyGameSnapshot(values || {});
    console.info('[Snowballz saves] Restored', values ? 'saved progress' : 'a clean game storage area', 'for', gameId);
    return !!values;
  }
  async function saveCloudProgress() {
    if (!activeGame) return false;
    var game = activeGame;
    var values = localSnapshot();
    var signature;
    try { signature = JSON.stringify(values); } catch (e) { return false; }
    if (signature !== lastLocalSaveSignature) {
      if (writeLocalGameSave(game.id, values)) lastLocalSaveSignature = signature;
    }
    if (!user || signature === lastSaveSignature) return true;
    if (saveBusy && savePromise) return await savePromise;
    var byteLength = new Blob([signature]).size;
    if (byteLength > 2500000) {
      console.warn('[Snowballz saves] Cloud save is too large (over 2.5 MB); the local browser backup is still saved.');
      return false;
    }
    saveBusy = true;
    savePromise = (async function () {
      try {
        var result = await client.from('game_saves').upsert({
          user_id: user.id,
          game_id: String(game.id),
          save_slot: CFG.saveSlot,
          save_data: { version: 2, values: values },
          updated_at: new Date().toISOString()
        }, { onConflict: 'user_id,game_id,save_slot' });
        if (result.error) throw result.error;
        lastSaveSignature = signature;
        console.info('[Snowballz saves] Complete progress snapshot synced for', game.id);
        return true;
      } catch (e) {
        console.warn('[Snowballz saves] Cloud save failed; local backup remains available:', e.message || e);
        return false;
      } finally {
        saveBusy = false;
        savePromise = null;
      }
    })();
    return await savePromise;
  }
  async function stopSaveLoop() {
    if (saveTimer) clearInterval(saveTimer);
    saveTimer = null;
    document.removeEventListener('visibilitychange', saveOnHidden);
    window.removeEventListener('pagehide', saveOnHidden);
    if (activeGame) await saveCloudProgress();
    if (savePromise) await savePromise;
    if (activeGame && user) await saveCloudProgress();
    activeGame = null;
    lastLocalSaveSignature = '';
    lastSaveSignature = '';
  }
  function saveOnHidden() {
    if (document.visibilityState === 'hidden') saveCloudProgress();
  }
  function startSaveLoop(game) {
    if (saveTimer) clearInterval(saveTimer);
    activeGame = game;
    lastLocalSaveSignature = '';
    lastSaveSignature = '';
    document.removeEventListener('visibilitychange', saveOnHidden);
    window.removeEventListener('pagehide', saveOnHidden);
    document.addEventListener('visibilitychange', saveOnHidden);
    window.addEventListener('pagehide', saveOnHidden);
    saveCloudProgress();
    saveTimer = setInterval(saveCloudProgress, CFG.saveEveryMs);
  }
  async function loadCloudSaveIfGameOpen() {
    if (!window.snowballzCurrentGnm || !window.snowballzCurrentGnm.id) return;
    var gameId = String(window.snowballzCurrentGnm.id);
    await restoreCloudSave(gameId);
    if (activeGame && String(activeGame.id) === gameId) startSaveLoop(activeGame);
  }
  if (typeof window.openEmbeddedGnm === 'function') {
    var originalOpenGame = window.openEmbeddedGnm;
    window.openEmbeddedGnm = async function (title, url, domain, file, gnmId) {
      var gameId = gnmId ? String(gnmId) : '';
      if (!gameId && Array.isArray(window.snowballzGnmCatalog)) {
        var match = window.snowballzGnmCatalog.find(function (g) { return g.url === url || g.file === file; });
        if (match) gameId = String(match.id);
      }
      await stopSaveLoop();
      gameId = gameId || String(url || title || 'unknown-game');
      var pausedGame = window.__snowballzPausedGame;
      var resumePaused = !!(pausedGame && pausedGame.id === gameId && pausedGame.url === url);
      var sameOrigin = false;
      try { sameOrigin = new URL(url, location.href).origin === location.origin; } catch (e) {}
      if (sameOrigin) await restoreCloudSave(gameId);
      var result = originalOpenGame.apply(this, arguments);
      var frame = document.getElementById('nite-gnm-frame');
      if (sameOrigin && frame) {
        function beginSaveTracking() {
          try {
            if (frame.contentWindow.location.origin !== location.origin) {
              console.info('[Snowballz saves] Game redirected off-site; automatic browser-storage saves are unavailable.');
              return;
            }
            startSaveLoop({ id: gameId, title: title || 'Game' });
            console.info('[Snowballz saves] Same-origin game storage detected for', gameId);
          } catch (e) {
            console.info('[Snowballz saves] Game storage is cross-origin; automatic browser-storage saves are unavailable.');
          }
        }
        if (resumePaused) beginSaveTracking();
        else frame.addEventListener('load', beginSaveTracking, { once: true });
      } else if (!sameOrigin) {
        console.info('[Snowballz saves] Skipping browser-storage hooks for external game:', gameId);
      }
      return result;
    };
  }
  window.snowballzGameSaves = {
    saveNow: saveCloudProgress,
    stop: stopSaveLoop,
    load: loadCloudSave,
    restore: restoreCloudSave,
    getActiveGame: function () { return activeGame; }
  };

  async function ensureSignedInCloudUser() {
    var authResult = await client.auth.getUser();
    if (authResult.error) throw authResult.error;
    var authUser = authResult.data && authResult.data.user;
    if (!authUser) throw new Error('Sign in to send messages.');
    if (!user || user.id !== authUser.id) await fetchProfile(authUser);
    return user;
  }

  // Anonymous, privacy-minimal pageview tracking. No IP address or full referrer is stored.
  function trackSnowballzVisit() {
    try {
      var visitorId = localStorage.getItem('snowballz.visitor_id');
      if (!visitorId) {
        visitorId = window.crypto && typeof window.crypto.randomUUID === 'function'
          ? window.crypto.randomUUID()
          : 'v-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
        localStorage.setItem('snowballz.visitor_id', visitorId);
      }
      var refHost = '';
      try { refHost = document.referrer ? new URL(document.referrer).hostname : ''; } catch (e) {}
      client.auth.getUser().then(function (authResult) {
        var authUser = authResult && authResult.data && authResult.data.user;
        return client.from('snowballz_visits').insert({
          visitor_id: visitorId,
          path: String(location.pathname || '/').slice(0, 300),
          referrer_host: refHost.slice(0, 180),
          user_id: authUser ? authUser.id : null
        });
      }).then(function (result) {
        if (result && result.error) console.warn('[Snowballz stats] Visit was not recorded:', result.error.message);
      }).catch(function (err) {
        console.warn('[Snowballz stats] Visit tracking unavailable:', err && err.message || err);
      });
    } catch (e) {
      console.warn('[Snowballz stats] Visit tracking unavailable:', e && e.message || e);
    }
  }
  trackSnowballzVisit();

  function mapCloudChatMessage(row) {
    return {
      id: row.id,
      userId: row.member_id || row.user_id,
      authUserId: row.user_id || null,
      username: row.username || 'member',
      content: row.content || '',
      createdAt: row.created_at,
      channel: row.channel,
      role: user && row.user_id === user.id && Array.isArray(user.badges) && user.badges.length ? user.badges[0].label : 'user',
      roles: user && row.user_id === user.id && Array.isArray(user.badges) ? user.badges.map(function (badge) { return badge.label || badge.id; }) : [],
      isEdited: false,
      reactions: [],
      profilePicture: null,
      themeColor: null
    };
  }
  var snowballzPublicChatRealtime = client.channel('snowballz-public-chat-live')
    .on('postgres_changes', {
      event: '*',
      schema: 'public',
      table: 'snowballz_chat_messages'
    }, function (payload) {
      try {
        window.dispatchEvent(new CustomEvent('snowballz-public-chat-updated', {
          detail: payload && payload.new ? payload.new : payload && payload.old || null
        }));
      } catch (e) {}
    })
    .subscribe();


  var snowballzChatMemberId = null;
  var snowballzSocialRealtimeChannel = null;
  function startSnowballzSocialRealtime(memberId) {
    if (snowballzSocialRealtimeChannel || !memberId) return;
    snowballzSocialRealtimeChannel = client.channel('snowballz-social-live-' + memberId)
      .on('postgres_changes', {event:'INSERT',schema:'public',table:'snowballz_dm_messages',filter:'recipient_id=eq.'+memberId}, function(payload) {
        try { window.dispatchEvent(new CustomEvent('snowballz-chat-notification', {detail:payload.new||{}})); } catch(e) {}
      })
      .on('postgres_changes', {event:'INSERT',schema:'public',table:'snowballz_friend_requests',filter:'recipient_id=eq.'+memberId}, function(payload) {
        try { window.dispatchEvent(new CustomEvent('snowballz-friend-request-notification', {detail:payload.new||{}})); } catch(e) {}
      })
      .subscribe();
  }
  async function ensureSnowballzChatMember() {
    await ensureSignedInCloudUser();
    var result = await client.rpc('snowballz_ensure_chat_member');
    if (result.error) throw result.error;
    snowballzChatMemberId = Number(result.data);
    window.snowballzChatMemberId = snowballzChatMemberId;
    startSnowballzSocialRealtime(snowballzChatMemberId);
    return snowballzChatMemberId;
  }
  async function memberForUserId(userId) {
    var result = await client.rpc('snowballz_get_or_create_chat_member', { p_user_id: userId });
    if (result.error) throw result.error;
    return Number(result.data);
  }
  function socialError(message) { return { success: false, error: message || 'This social action failed.' }; }
  function mapDmRow(row, friend) {
    return {
      id: row.id,
      senderId: Number(row.sender_id),
      recipientId: Number(row.recipient_id),
      username: Number(row.sender_id) === Number(snowballzChatMemberId) ? (user && user.username || 'You') : (friend && friend.username || 'Friend'),
      content: row.content || '',
      createdAt: row.created_at,
      isEdited: !!row.edited_at,
      reactions: []
    };
  }
  async function socialApi(endpoint, method, body) {
    var verb = (method || 'GET').toUpperCase();
    var path = String(endpoint || '').split('?')[0];
    if (path === '/api/leaderboards/games' && verb === 'GET') {
      var gameRows = await client.rpc('snowballz_leaderboard_games_playtime');
      if (gameRows.error) throw new Error('Games leaderboard: ' + gameRows.error.message);
      return {success:true,entries:(gameRows.data || []).map(function(x){return {
        gameId:x.game_id,totalSeconds:Number(x.total_seconds || 0),
        playersCount:Number(x.players_count || 0),sessionsCount:Number(x.sessions_count || 0)
      };})};
    }
    if (path === '/api/leaderboards/playtime' && verb === 'GET') {
      var allRows = await client.rpc('snowballz_leaderboard_playtime');
      if (allRows.error) throw new Error('All-time leaderboard: ' + allRows.error.message);
      return {success:true,entries:(allRows.data || []).map(function(x){return {
        rank:Number(x.rank),username:x.username,displayName:x.display_name || x.username,
        totalSeconds:Number(x.total_seconds),gamesPlayed:Number(x.games_played || 1)
      };})};
    }
    if (path === '/api/leaderboards/weekly' && verb === 'GET') {
      var weeklyRows = await client.rpc('snowballz_leaderboard_weekly_playtime');
      if (weeklyRows.error) throw new Error('Weekly leaderboard: ' + weeklyRows.error.message);
      return {success:true,entries:(weeklyRows.data || []).map(function(x){return {
        rank:Number(x.rank),username:x.username,displayName:x.display_name || x.username,
        totalSeconds:Number(x.total_seconds),gamesPlayed:Number(x.games_played || 1)
      };})};
    }
    var gameLbMatch = path.match(/^\/api\/leaderboards\/game\/(.+)$/);
    if (gameLbMatch && verb === 'GET') {
      var gameId = decodeURIComponent(gameLbMatch[1]).slice(0,120);
      if (!gameId) throw new Error('Choose a game first.');
      var gameLb = await client.rpc('snowballz_leaderboard_game_playtime', {p_game_id:gameId});
      if (gameLb.error) throw new Error('Game leaderboard: ' + gameLb.error.message);
      return {success:true,entries:(gameLb.data || []).map(function(x){return {
        rank:Number(x.rank),username:x.username,displayName:x.display_name || x.username,
        totalSeconds:Number(x.total_seconds),gamesPlayed:1
      };})};
    }
    var me = await ensureSnowballzChatMember();

    var reactionMatch=path.match(/^\/api\/chat\/reactions\/(public|dm)\/(\d+)$/);
    if(reactionMatch && verb==='POST'){
      var reactionResult=await client.rpc('snowballz_toggle_chat_reaction',{
        p_type:reactionMatch[1],p_message_id:Number(reactionMatch[2]),p_emoji:String(body&&body.emoji||'')
      });
      if(reactionResult.error)throw reactionResult.error;
      return {success:true,reactions:reactionResult.data||[]};
    }

    var memberProfileMatch=path.match(/^\/api\/users\/(\d+)\/profile$/);
    if(memberProfileMatch && verb==='GET'){
      var publicProfile=await client.rpc('snowballz_public_chat_profile',{p_member_id:Number(memberProfileMatch[1])});
      if(publicProfile.error)throw publicProfile.error;
      var p=publicProfile.data&&publicProfile.data[0];
      if(!p)return {success:false,error:'Member profile not found.'};
      var memberAccount=await client.from('snowballz_chat_members').select('user_id').eq('id',Number(p.member_id)).maybeSingle();
      if(memberAccount.error)throw memberAccount.error;
      var publicBadgeRows=memberAccount.data?await client.from('snowballz_user_badges').select('badge_key,snowballz_badge_catalog(label,category,color)').eq('user_id',memberAccount.data.user_id):{data:[],error:null};
      if(publicBadgeRows.error)throw publicBadgeRows.error;
      var publicBadges=(publicBadgeRows.data||[]).map(function(item){var meta=item.snowballz_badge_catalog||{};return{id:item.badge_key,label:meta.label||item.badge_key,description:meta.category||'',icon:item.badge_key,color:meta.color||'#75b7ff',unlocked:true};});
      var publicRoles=publicBadges.map(function(item){return item.label;});
      return {success:true,profile:{id:Number(p.member_id),username:p.username,displayName:p.display_name||p.username,name:p.display_name||p.username,bio:p.bio||'',profilePicture:p.avatar_url||'',profileBanner:'',createdAt:p.created_at,roles:publicRoles,role:publicRoles[0]||'user',badges:publicBadges}};
    }
    if(path==='/api/chat/media' && verb==='POST'){
      var dataUrl=String(body&&body.dataUrl||'');
      var match=dataUrl.match(/^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/);
      if(!match)throw new Error('Choose a PNG, JPEG, GIF, or WebP image.');
      var raw=atob(match[2]),bytes=new Uint8Array(raw.length);
      for(var bi=0;bi<raw.length;bi++)bytes[bi]=raw.charCodeAt(bi);
      if(bytes.length>4*1024*1024)throw new Error('Images must be 4 MB or smaller.');
      var ext=match[1]==='image/jpeg'?'jpg':match[1].split('/')[1];
      var mediaId=window.crypto&&crypto.randomUUID?crypto.randomUUID():'m-'+Date.now().toString(36)+Math.random().toString(36).slice(2,8);
      var storagePath=user.id+'/'+mediaId+'.'+ext;
      var mediaBlob=new Blob([bytes],{type:match[1]});
      var storage=client.storage.from('snowballz-chat-media');
      var uploaded=await storage.upload(storagePath,mediaBlob,{upsert:false,contentType:match[1],cacheControl:'3600'});
      if(uploaded.error)throw uploaded.error;
      var publicUrl=storage.getPublicUrl(storagePath).data.publicUrl;
      var savedMedia=await client.from('snowballz_chat_media').insert({id:mediaId,user_id:user.id,storage_path:storagePath,public_url:publicUrl,content_type:match[1],byte_size:bytes.length});
      if(savedMedia.error){await storage.remove([storagePath]);throw savedMedia.error;}
      return {success:true,mediaId:mediaId};
    }
    if (path === '/api/friends' && verb === 'GET') {
      var fr = await client.from('snowballz_friendships').select('member_low,member_high').or('member_low.eq.'+me+',member_high.eq.'+me);
      if (fr.error) throw fr.error;
      var ids = (fr.data || []).map(function(x){return Number(x.member_low)===me?Number(x.member_high):Number(x.member_low);});
      if (!ids.length) return {success:true,friends:[]};
      var mr = await client.from('snowballz_chat_members').select('id,username,avatar_url,last_seen_at').in('id',ids);
      if (mr.error) throw mr.error;
      var friends = await Promise.all((mr.data || []).map(async function(m){
        var dm = await client.from('snowballz_dm_messages').select('content,created_at,sender_id,read_at').or('and(sender_id.eq.'+me+',recipient_id.eq.'+m.id+'),and(sender_id.eq.'+m.id+',recipient_id.eq.'+me+')').order('created_at',{ascending:false}).limit(1);
        var unread = await client.from('snowballz_dm_messages').select('id',{count:'exact',head:true}).eq('sender_id',m.id).eq('recipient_id',me).is('read_at',null);
        if (dm.error) throw dm.error;
        if (unread.error) throw unread.error;
        var last = dm.data && dm.data[0];
        return {friendId:Number(m.id),username:m.username,profilePicture:m.avatar_url||'',isOnline:!!(m.last_seen_at && Date.now()-new Date(m.last_seen_at).getTime()<90000),lastSeen:m.last_seen_at||null,lastMessage:last?last.content:'',lastMessageTime:last?last.created_at:'',unreadCount:unread.count||0,unread:(unread.count||0)>0};
      }));
      friends.sort(function(a,b){return new Date(b.lastMessageTime||0)-new Date(a.lastMessageTime||0);});
      return {success:true,friends:friends};
    }
    if (path === '/api/friends/requests' && verb === 'GET') {
      var rq = await client.from('snowballz_friend_requests').select('requester_id,created_at').eq('recipient_id',me).eq('status','pending').order('created_at',{ascending:false});
      if (rq.error) throw rq.error;
      var requestIds=(rq.data||[]).map(function(x){return Number(x.requester_id);});
      var requestMembers=requestIds.length?await client.from('snowballz_chat_members').select('id,username').in('id',requestIds):{data:[],error:null};
      if(requestMembers.error)throw requestMembers.error;
      return {success:true,requests:(requestMembers.data||[]).map(function(x){return {requesterId:Number(x.id),username:x.username};})};
    }
    if (path === '/api/friends' && verb === 'POST') {
      var target=String(body&&body.username||'').trim().replace(/^@/,'').toLowerCase();
      if(!target)throw new Error('Enter a username.');
      if(target.toLowerCase()===String(user.username||'').toLowerCase())throw new Error('You cannot add yourself.');
      var profileResult=await client.rpc('snowballz_find_chat_member_by_username',{p_username:target});
      if(profileResult.error)throw profileResult.error;
      var foundProfile=profileResult.data && profileResult.data[0];
      if(!foundProfile)throw new Error('No account found with that username.');
      var otherId=Number(foundProfile.member_id);
      var existing=await client.from('snowballz_friendships').select('id').or('and(member_low.eq.'+Math.min(me,otherId)+',member_high.eq.'+Math.max(me,otherId)+')').maybeSingle();
      if(existing.error)throw existing.error;
      if(existing.data)return {success:true,status:'accepted',friend:{friendId:otherId,username:foundProfile.username,status:'accepted'}};
      var reverse=await client.from('snowballz_friend_requests').select('id').eq('requester_id',otherId).eq('recipient_id',me).eq('status','pending').maybeSingle();
      if(reverse.error)throw reverse.error;
      if(reverse.data){
        var accept=await client.from('snowballz_friend_requests').update({status:'accepted',updated_at:new Date().toISOString()}).eq('id',reverse.data.id);
        if(accept.error)throw accept.error;
        var low=Math.min(me,otherId),high=Math.max(me,otherId);
        var ins=await client.from('snowballz_friendships').upsert({member_low:low,member_high:high},{onConflict:'member_low,member_high'});
        if(ins.error)throw ins.error;
        return {success:true,status:'accepted',friend:{friendId:otherId,username:foundProfile.username,status:'accepted'}};
      }
      var sent=await client.from('snowballz_friend_requests').insert({requester_id:me,recipient_id:otherId,status:'pending'});
      if(sent.error)throw sent.error;
      return {success:true,status:'pending',friend:{friendId:otherId,username:profileResult.data.username,status:'pending'}};
    }
    var acceptMatch=path.match(/^\/api\/friends\/accept\/(\d+)$/);
    if(acceptMatch && verb==='POST'){
      var requester=Number(acceptMatch[1]);
      var upd=await client.from('snowballz_friend_requests').update({status:'accepted',updated_at:new Date().toISOString()}).eq('requester_id',requester).eq('recipient_id',me).eq('status','pending');
      if(upd.error)throw upd.error;
      var pair=await client.from('snowballz_friendships').upsert({member_low:Math.min(me,requester),member_high:Math.max(me,requester)},{onConflict:'member_low,member_high'});
      if(pair.error)throw pair.error;
      return {success:true};
    }
    var declineMatch=path.match(/^\/api\/friends\/decline\/(\d+)$/);
    if(declineMatch && verb==='POST'){
      var declined=await client.from('snowballz_friend_requests').update({status:'declined',updated_at:new Date().toISOString()}).eq('requester_id',Number(declineMatch[1])).eq('recipient_id',me).eq('status','pending');
      if(declined.error)throw declined.error;
      return {success:true};
    }
    var removeMatch=path.match(/^\/api\/friends\/(\d+)$/);
    if(removeMatch && verb==='DELETE'){
      var removeId=Number(removeMatch[1]);
      var removed=await client.from('snowballz_friendships').delete().eq('member_low',Math.min(me,removeId)).eq('member_high',Math.max(me,removeId));
      if(removed.error)throw removed.error;
      return {success:true};
    }
    var dmGet=path.match(/^\/api\/messages\/(\d+)$/);
    if(dmGet && verb==='GET'){
      var friendId=Number(dmGet[1]);
      var frProfile=await client.from('snowballz_chat_members').select('id,username').eq('id',friendId).maybeSingle();
      if(frProfile.error)throw frProfile.error;
      var msgs=await client.from('snowballz_dm_messages').select('id,sender_id,recipient_id,content,created_at,edited_at,read_at').or('and(sender_id.eq.'+me+',recipient_id.eq.'+friendId+'),and(sender_id.eq.'+friendId+',recipient_id.eq.'+me+')').order('created_at',{ascending:true}).limit(200);
      if(msgs.error)throw msgs.error;
      var readResult=await client.rpc('snowballz_mark_dms_read',{p_sender_id:friendId});
      if(readResult.error)throw readResult.error;
      var dmRows=(msgs.data||[]).map(function(row){return mapDmRow(row,frProfile.data);});
      if(dmRows.length){
        var dmReactions=await client.rpc('snowballz_get_chat_reactions',{
          p_type:'dm',p_message_ids:dmRows.map(function(row){return Number(row.id);})
        });
        if(dmReactions.error)throw dmReactions.error;
        var dmReactionMap={};
        (dmReactions.data||[]).forEach(function(entry){dmReactionMap[String(entry.message_id)]=entry.reactions||[];});
        dmRows.forEach(function(row){row.reactions=dmReactionMap[String(row.id)]||[];});
      }
      return {success:true,messages:dmRows};
    }
    var dmPost=path.match(/^\/api\/messages\/(\d+)$/);
    if(dmPost && verb==='POST'){
      var to=Number(dmPost[1]),content=String(body&&body.content||'').trim().slice(0,1000);
      if(!content)throw new Error('Write a message first.');
      var inserted=await client.from('snowballz_dm_messages').insert({sender_id:me,recipient_id:to,content:content}).select('id,sender_id,recipient_id,content,created_at,edited_at,read_at').single();
      if(inserted.error)throw inserted.error;
      var recipient=await client.from('snowballz_chat_members').select('id,username').eq('id',to).maybeSingle();
      return {success:true,message:mapDmRow(inserted.data,recipient.data)};
    }
    var dmItem=path.match(/^\/api\/messages\/(\d+)$/);
    if(dmItem && verb==='PUT'){
      var edit=await client.from('snowballz_dm_messages').update({content:String(body&&body.content||'').trim().slice(0,1000),edited_at:new Date().toISOString()}).eq('id',Number(dmItem[1])).eq('sender_id',me).select('id').maybeSingle();
      if(edit.error)throw edit.error;
      return {success:true};
    }
    if(dmItem && verb==='DELETE'){
      var del=await client.from('snowballz_dm_messages').delete().eq('id',Number(dmItem[1]));
      if(del.error)throw del.error;
      return {success:true};
    }
    if(path==='/api/chat/notifications' && verb==='GET'){
      var unreadRows=await client.from('snowballz_dm_messages').select('sender_id').eq('recipient_id',me).is('read_at',null);
      if(unreadRows.error)throw unreadRows.error;
      var bySender={};(unreadRows.data||[]).forEach(function(x){bySender[x.sender_id]=(bySender[x.sender_id]||0)+1;});
      return {success:true,totalUnread:(unreadRows.data||[]).length,bySender:bySender};
    }
    throw new Error('This Snowballz social action is not supported yet.');
  }

  // Game playtime tracking: one authenticated Supabase row per game session.
  var activePlaySessionId = null;
  var activePlayGameId = null;
  var activePlayStartedAt = null;
  var playSessionTimer = null;
  var playSessionBusy = false;
  var playSessionGeneration = 0;

  function playSessionElapsedSeconds() {
    return activePlayStartedAt ? Math.max(0, Math.floor((Date.now() - Date.parse(activePlayStartedAt)) / 1000)) : 0;
  }

  async function updatePlaySession() {
    if (!activePlaySessionId || playSessionBusy) return;
    playSessionBusy = true;
    var sessionId = activePlaySessionId;
    var gameId = activePlayGameId;
    try {
      var result = await client.from('play_sessions')
        .update({ ended_at: new Date().toISOString() })
        .eq('id', sessionId)
        .eq('user_id', user && user.id)
        .select('id,game_id,started_at,ended_at,duration_seconds')
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error('No session row was updated. Check play_sessions RLS policies and user_id.');
      console.info('[Snowballz playtime] ✓ HEARTBEAT SAVED', {
        game: gameId, sessionId: sessionId,
        storedSeconds: Number(result.data.duration_seconds || 0),
        elapsedSeconds: playSessionElapsedSeconds()
      });
    } catch (e) {
      console.error('[Snowballz playtime] ✗ HEARTBEAT FAILED — playtime may stop increasing:', e.message || e, e);
    } finally {
      playSessionBusy = false;
    }
  }

  async function finishActivePlaySession() {
    if (playSessionTimer) { clearInterval(playSessionTimer); playSessionTimer = null; }
    var sessionId = activePlaySessionId;
    var gameId = activePlayGameId;
    var elapsed = playSessionElapsedSeconds();
    activePlaySessionId = null;
    activePlayGameId = null;
    activePlayStartedAt = null;
    if (!sessionId || !user) return;
    try {
      var result = await client.from('play_sessions')
        .update({ ended_at: new Date().toISOString() })
        .eq('id', sessionId)
        .eq('user_id', user.id)
        .select('id,game_id,started_at,ended_at,duration_seconds')
        .maybeSingle();
      if (result.error) throw result.error;
      if (!result.data) throw new Error('No session row was finalized. Check play_sessions RLS policies and user_id.');
      console.info('[Snowballz playtime] ✓ SESSION FINALIZED IN SUPABASE', {
        game: gameId, sessionId: sessionId,
        storedSeconds: Number(result.data.duration_seconds || 0),
        elapsedSeconds: elapsed, row: result.data
      });
    } catch (e) {
      console.error('[Snowballz playtime] ✗ COULD NOT SAVE SESSION END:', e.message || e, e);
    }
  }

  async function stopPlaySession() {
    // Invalidate any pending start request so a fast game exit cannot leave a ghost session.
    playSessionGeneration++;
    await finishActivePlaySession();
  }

  async function startPlaySession(gameId) {
    var id = String(gameId || '').trim().slice(0, 120);
    var requestGeneration = ++playSessionGeneration;
    console.info('[Snowballz playtime] Start requested for game:', id || '(missing ID)');
    try {
      if (!id) throw new Error('A game ID is required to track playtime.');
      await finishActivePlaySession();
      var signedInUser = await ensureSignedInCloudUser();
      if (requestGeneration !== playSessionGeneration) {
        console.info('[Snowballz playtime] Start cancelled because the game was exited before authentication completed.');
        return { success: false, cancelled: true };
      }
      console.info('[Snowballz playtime] Auth confirmed; inserting session for user:', signedInUser.id);
      var startedAt = new Date().toISOString();
      var inserted = await client.from('play_sessions')
        .insert({ user_id: signedInUser.id, game_id: id, started_at: startedAt, ended_at: startedAt })
        .select('id,game_id,user_id,started_at,ended_at,duration_seconds')
        .single();
      if (inserted.error) throw inserted.error;
      if (!inserted.data || !inserted.data.id) throw new Error('Supabase did not return the inserted play_sessions row.');
      if (requestGeneration !== playSessionGeneration) {
        await client.from('play_sessions').update({ ended_at: new Date().toISOString() })
          .eq('id', inserted.data.id).eq('user_id', signedInUser.id);
        console.info('[Snowballz playtime] Inserted session was immediately finalized because the game was already exited:', inserted.data.id);
        return { success: false, cancelled: true };
      }
      activePlaySessionId = inserted.data.id;
      activePlayGameId = id;
      activePlayStartedAt = inserted.data.started_at || startedAt;
      playSessionTimer = window.setInterval(updatePlaySession, 30000);
      console.info('[Snowballz playtime] ✓ SESSION INSERTED IN SUPABASE — counting started', {
        game: id, sessionId: activePlaySessionId, userId: signedInUser.id, startedAt: activePlayStartedAt,
        heartbeatEverySeconds: 30, storedSeconds: Number(inserted.data.duration_seconds || 0), row: inserted.data
      });
      return { success: true, sessionId: activePlaySessionId };
    } catch (e) {
      if (requestGeneration === playSessionGeneration) {
        console.error('[Snowballz playtime] ✗ TRACKING DID NOT START:', e.message || e, e);
      }
      throw e;
    }
  }

  window.addEventListener('pagehide', function () {
    // Best effort only: the regular heartbeat and DB trigger keep stored duration current.
    if (activePlaySessionId && user) {
      var sessionId = activePlaySessionId;
      client.from('play_sessions').update({ ended_at: new Date().toISOString() })
        .eq('id', sessionId).eq('user_id', user.id)
        .select('id,duration_seconds')
        .maybeSingle()
        .then(function (result) {
          if (result.error) console.error('[Snowballz playtime] ✗ Page-close save failed:', result.error.message || result.error);
          else console.info('[Snowballz playtime] ✓ Page-close timestamp saved:', result.data || sessionId);
        });
    }
  });
  window.snowballzCloudChat = {
    handles: function (endpoint) {
      return typeof endpoint === 'string' && (endpoint.indexOf('/api/public-messages') === 0 || endpoint.indexOf('/api/friends') === 0 || endpoint.indexOf('/api/messages/') === 0 || endpoint.indexOf('/api/chat/notifications') === 0 || endpoint.indexOf('/api/chat/media') === 0 || endpoint.indexOf('/api/chat/reactions/') === 0 || endpoint.indexOf('/api/leaderboards/') === 0 || endpoint === '/api/profiles' || endpoint.indexOf('/api/profiles/') === 0 || endpoint === '/api/users/me/bio' || /^\/api\/users\/profile(?:\?|$)/.test(endpoint) || /^\/api\/users\/\d+\/profile(?:\?|$)/.test(endpoint));
    },
    getMemberId: function () { return snowballzChatMemberId; },
    startPlaySession: startPlaySession,
    stopPlaySession: stopPlaySession,
    api: async function (endpoint, method, body) {
      var profileEndpoint = String(endpoint || '');
      if (profileEndpoint === '/api/profiles' || profileEndpoint.indexOf('/api/profiles/') === 0 || profileEndpoint === '/api/users/me/bio' || /^\/api\/users\/profile(?:\?|$)/.test(profileEndpoint)) {
        if (!window.snowballzProfiles || typeof window.snowballzProfiles.api !== 'function') throw new Error('Account services are still starting. Please try again.');
        return window.snowballzProfiles.api(endpoint, method, body);
      }
      if (String(endpoint || '').indexOf('/api/public-messages') !== 0) return socialApi(endpoint, method, body);
      var verb = (method || 'GET').toUpperCase();
      var path = String(endpoint || '').split('?')[0];
      var base = '/api/public-messages';
      var channel = path.slice(base.length);
      if (channel.charAt(0) === '/') channel = channel.slice(1);
      if (verb === 'GET') {
        var query = client.from('snowballz_chat_messages')
          .select('id,user_id,member_id,username,channel,content,reply_to_id,created_at')
          .order('created_at', { ascending: true }).limit(200);
        if (channel) query = query.eq('channel', channel);
        var result = await query;
        if (result.error) throw result.error;
        var rows = (result.data || []).map(mapCloudChatMessage);
        var badgeUserIds = Array.from(new Set(rows.map(function (row) { return row.authUserId; }).filter(Boolean)));
        if (badgeUserIds.length) {
          var badgeRows = await client.from('snowballz_user_badges').select('user_id,badge_key,snowballz_badge_catalog(label)').in('user_id', badgeUserIds);
          if (badgeRows.error) throw badgeRows.error;
          var badgeMap = {};
          (badgeRows.data || []).forEach(function (item) {
            var label = item.snowballz_badge_catalog && item.snowballz_badge_catalog.label || item.badge_key;
            (badgeMap[item.user_id] || (badgeMap[item.user_id] = [])).push(label);
          });
          rows.forEach(function (row) { row.roles = badgeMap[row.authUserId] || []; row.role = row.roles[0] || 'user'; });
        }
        if (rows.length && user) {
          await ensureSnowballzChatMember();
          var publicReactions = await client.rpc('snowballz_get_chat_reactions', {
            p_type: 'public', p_message_ids: rows.map(function (row) { return Number(row.id); })
          });
          if (publicReactions.error) throw publicReactions.error;
          var publicReactionMap = {};
          (publicReactions.data || []).forEach(function (entry) { publicReactionMap[String(entry.message_id)] = entry.reactions || []; });
          rows.forEach(function (row) { row.reactions = publicReactionMap[String(row.id)] || []; });
        }
        if (channel) return { success: true, messages: rows };
        var grouped = { 'chat-1': [], 'chat-2': [], media: [], announcements: [] };
        rows.forEach(function (row) { if (grouped[row.channel]) grouped[row.channel].push(row); });
        return { success: true, channels: grouped };
      }
      if (verb === 'POST' && channel) {
        await ensureSnowballzChatMember();
        if (channel === 'announcements') throw new Error('Announcements are read-only for now.');
        if (channel === 'media' && body && body.mediaId) throw new Error('Image uploads are not connected yet. Text messages still work.');
        var content = String(body && body.content || '').trim().slice(0, body && body.mediaId ? 800 : 1000);
        if (body && body.mediaId) {
          var mediaRow=await client.from('snowballz_chat_media').select('public_url').eq('id',String(body.mediaId)).eq('user_id',user.id).maybeSingle();
          if(mediaRow.error)throw mediaRow.error;
          if(!mediaRow.data)throw new Error('That uploaded image is unavailable.');
          content=(content?content+'\n':'')+'[[img:'+mediaRow.data.public_url+']]';
        }
        if (!content) throw new Error('Write a message first.');
        var inserted = await client.from('snowballz_chat_messages').insert({
          user_id: user.id,
          channel: channel,
          content: content,
          reply_to_id: body && body.replyToId ? Number(body.replyToId) : null
        }).select('id,user_id,member_id,username,channel,content,reply_to_id,created_at').single();
        if (inserted.error) throw inserted.error;
        return { success: true, message: mapCloudChatMessage(inserted.data) };
      }
      var publicMessageMatch=channel.match(/^(\d+)$/);
      if(publicMessageMatch && verb==='PUT'){
        await ensureSignedInCloudUser();
        var edited=await client.from('snowballz_chat_messages').update({content:String(body&&body.content||'').trim().slice(0,1000)}).eq('id',Number(publicMessageMatch[1])).eq('user_id',user.id).select('id').maybeSingle();
        if(edited.error)throw edited.error;
        return {success:true,content:String(body&&body.content||'').trim().slice(0,1000)};
      }
      if(publicMessageMatch && verb==='DELETE'){
        var removed=await client.from('snowballz_chat_messages').delete().eq('id',Number(publicMessageMatch[1]));
        if(removed.error)throw removed.error;
        return {success:true};
      }
      throw new Error('This chat action is not supported by the Supabase chat setup yet.');
    }
  };

  window.snowballzCloudAi = {
    getProviders: async function() {
      var result=await client.functions.invoke('snowballz-ai',{body:{action:'models'}});
      if(result.error)throw new Error(result.error.message||'Could not load AI provider status.');
      if(!result.data||!result.data.success)throw new Error(result.data&&result.data.error||'Could not load AI provider status.');
      return result.data;
    },
    request: async function(provider, model, prompt, imageDataUrl, history) {
      var bar=document.getElementById('sz-site-loader');
      if(bar){bar.classList.remove('done');bar.classList.add('active');}
      try {
        if (imageDataUrl && provider !== 'chatgpt' && provider !== 'gemini') throw new Error('Image understanding is currently available through the ChatGPT provider. Select ChatGPT or remove the image.');
        if (imageDataUrl && imageDataUrl.length > 5 * 1024 * 1024) throw new Error('That image is too large. Choose a smaller screenshot.');
        var messages = [{role:'system',content:'You are Snowballz AI, a helpful, accurate assistant. Be clear, practical, and honest about uncertainty.'}];
        (Array.isArray(history)?history.slice(-10):[]).forEach(function(item){if(item&&(item.role==='user'||item.role==='assistant')&&typeof item.content==='string')messages.push({role:item.role,content:item.content.slice(0,12000)});});
        if(prompt)messages.push({role:'user',content:String(prompt).slice(0,12000)});
        if(imageDataUrl){if(!prompt)messages.push({role:'user',content:'Please analyze this image.'});var last=messages[messages.length-1];if(last&&last.role==='user'){last.content=[{type:'text',text:typeof last.content==='string'?last.content:'Please analyze this image.'},{type:'image_url',image_url:{url:imageDataUrl}}];}}
        var result=await client.functions.invoke('snowballz-ai',{body:{provider:provider,model:model,messages:messages}});
        if(result.error)throw new Error(result.error.message||'AI function request failed.');
        if(!result.data||!result.data.success)throw new Error(result.data&&result.data.error||'AI request failed.');
        return result.data;
      } finally {
        if(bar){bar.classList.remove('active');bar.classList.add('done');}
      }
    }
  };

  window.snowballzProfiles = {
    load: refreshAuth,
    switch: function () { return Promise.resolve(); },
    getActive: function () { return profile; },
    getUser: function () { return user; },
    getToken: function () { return null; },
    api: async function (endpoint, method, body) {
      var m = (method || 'GET').toUpperCase();
      // Snowballz V2 has one customizable account profile per auth user. Map the
      // legacy create-profile action to the signed-in user's profile update.
      if (endpoint === '/api/profiles' && m === 'POST' && user) {
        endpoint = '/api/profiles/' + user.id;
        m = 'PUT';
      }
      if (endpoint === '/api/auth/me') {
        await refreshAuth();
        return { success: true, authenticated: !!user, user: user, profiles: profile ? [profile] : [] };
      }
      if (endpoint === '/api/profiles' && m === 'GET') {
        return { success: true, profiles: profile ? [profile] : [] };
      }
      if (endpoint.indexOf('/api/users/profile') === 0 && m === 'GET' && user) {
        var requestedId = (endpoint.match(/[?&]id=([^&]+)/) || [])[1];
        if (requestedId && decodeURIComponent(requestedId) !== user.id) throw new Error('You can only view your own account details here.');
        return { success: true, profile: { id: user.id, username: user.username, name: user.display_name || user.username, displayName: user.display_name || user.username, bio: user.bio || '', profilePicture: user.avatar_url || '', profileBanner: '', badges: Array.isArray(user.badges) ? user.badges : [] } };
      }
      if (endpoint === '/api/users/me/bio' && m === 'PUT' && user) {
        body = Object.assign({}, body || {}, { bio: String(body && body.bio || '').slice(0, 300) });
      } else if (endpoint.indexOf('/api/profiles/') === 0 && m === 'PUT' && user) {
        var targetId = decodeURIComponent(endpoint.slice('/api/profiles/'.length));
        if (targetId !== user.id) throw new Error('You can only edit your own profile.');
      } else {
        throw new Error('This profile action is not supported by the current Supabase setup.');
      }
      var patch = {};
      var saved = Object.assign({}, authAccount && authAccount.user_metadata && authAccount.user_metadata.snowballz_profile || {});
      if (Object.prototype.hasOwnProperty.call(body, 'name')) patch.display_name = String(body.name || '').trim().slice(0, 32) || user.username;
      if (Object.prototype.hasOwnProperty.call(body, 'bio')) patch.bio = String(body.bio || '').slice(0, 300);
      if (Object.prototype.hasOwnProperty.call(body, 'avatar_url')) patch.avatar_url = body.avatar_url || null;
      for (var prefKey of ['themeColor', 'preferences', 'shortcuts', 'avatar']) {
        if (!Object.prototype.hasOwnProperty.call(body, prefKey)) continue;
        var prefValue = body[prefKey];
        if ((prefKey === 'preferences' || prefKey === 'shortcuts') && typeof prefValue === 'string') {
          try { prefValue = JSON.parse(prefValue); } catch (e) {}
        }
        if (prefKey === 'preferences' && prefValue && typeof prefValue === 'object') {
          prefValue = Object.assign({}, prefValue);
          var mediaBucket = 'snowballz-profile-media';
          var mediaStore = client.storage.from(mediaBucket);
          for (var mediaField of ['profilePicture', 'profileBanner']) {
            var mediaValue = prefValue[mediaField];
            var mediaPath = user.id + '/' + (mediaField === 'profilePicture' ? 'profile-picture' : 'profile-banner');
            if (mediaValue === '') {
              var removedMedia = await mediaStore.remove([mediaPath]);
              if (removedMedia.error) throw removedMedia.error;
            } else if (typeof mediaValue === 'string' && mediaValue.indexOf('data:image/') === 0) {
              var mediaBlob = await (await fetch(mediaValue)).blob();
              if (mediaBlob.size > 300 * 1024) throw new Error('Profile images must be 300 KB or smaller.');
              var uploadedMedia = await mediaStore.upload(mediaPath, mediaBlob, {
                upsert: true,
                contentType: mediaBlob.type || 'image/png',
                cacheControl: '3600'
              });
              if (uploadedMedia.error) throw uploadedMedia.error;
              var publicMedia = mediaStore.getPublicUrl(mediaPath);
              var publicUrl = publicMedia && publicMedia.data && publicMedia.data.publicUrl || '';
              // Bust the public-object cache after an upsert so the new avatar/banner
              // appears immediately instead of showing a stale image for an hour.
              prefValue[mediaField] = publicUrl ? publicUrl + (publicUrl.indexOf('?') === -1 ? '?' : '&') + 'v=' + Date.now() : '';
            }
          }
        }
        if (prefKey === 'preferences' && prefValue && typeof prefValue === 'object' && Object.prototype.hasOwnProperty.call(prefValue, 'profilePicture')) {
          patch.avatar_url = prefValue.profilePicture || null;
        }
        saved[prefKey] = prefValue;
      }
      if (Object.keys(patch).length) {
        var upd = await client.from('profiles').update(patch).eq('id', user.id)
          .select('id,username,display_name,avatar_url,bio,created_at,updated_at,is_banned').single();
        if (upd.error) throw upd.error;
        user = upd.data;
      }
      var authUpd = await client.auth.updateUser({
        data: Object.assign({}, authAccount && authAccount.user_metadata || {}, { snowballz_profile: saved })
      });
      if (authUpd.error) throw authUpd.error;
      authAccount = authUpd.data.user || authAccount;
      profile = makeProfile(user);
      window.snowballzCloudUser = user;
      window.snowballzCloudProfile = profile;
      if (endpoint === '/api/users/me/bio') return { success: true, bio: user.bio };
      return { success: true, profile: profile };
    },
    renderLetterAvatar: function (name) {
      var letter = (name || '?').charAt(0).toUpperCase();
      return '<div class="letter-av" aria-hidden="true">' + letter + '</div>';
    },
    syncSettings: function () {},
    checkAuth: refreshAuth,
    openAuth: function (mode) {
      var modal = document.getElementById('profiles-modal');
      if (modal) modal.hidden = false;
      setMode(mode || 'login');
    },
    getClientId: function () { return ''; }
  };
  setMode('login');
  refreshAuth().catch(function (e) {
    console.warn('[Snowballz] Auth initialization failed:', e.message || e);
    setUser(null);
  });
  client.auth.onAuthStateChange(function (event, session) {
    if (event === 'SIGNED_OUT' || !session) {
      setUser(null);
      stopSaveLoop();
    } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
      fetchProfile(session.user).catch(function (e) {
        console.error('[Snowballz] Could not load account profile:', e.message || e);
      });
    }
  });
  // Refresh last_seen_at while an authenticated tab is active so friend presence stays accurate.
  async function pulseSnowballzPresence() {
    if (!user || document.visibilityState === 'hidden') return;
    try { await ensureSnowballzChatMember(); } catch (e) {
      console.warn('[Snowballz] Presence heartbeat unavailable:', e && e.message || e);
    }
  }
  window.setInterval(pulseSnowballzPresence, 45000);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'visible') pulseSnowballzPresence();
  });
})();