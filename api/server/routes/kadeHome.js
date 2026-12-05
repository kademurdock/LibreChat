/* ─────────────────────────────────────────────────────────────────────────────
 * KADE HOME — the web learns the iPhone app's map (Part 116.3, Sep 2 2026)
 *
 * Her words, tonight: "I hate mainly the sidebar where there's some stuff on a
 * page, then different stuff on the page depending on where the sidebar is
 * flipped… it's hard to find things. …when there are features on web I forgot
 * to port to native, the fallback is the web, and it's annoying that the web
 * is so annoying."
 *
 * Her call on scope: a HOME LAYER on top of LibreChat, not a rewrite, and it
 * MIRRORS THE NATIVE APP EXACTLY — same section names, same order, same
 * spoken labels and hints — so a feature learned on the phone is in the same
 * place on the web. Source of truth for the order and the words is
 * kade-ai-native ContentView.swift `signedInSection` (Your account → Talk →
 * Tools, six rows of two → Settings and help → Admin → Sign out). When native
 * changes its home, this file changes to match; never the other way round.
 *
 * Built the July-18 way (NAV_UNIFY): server-rendered pages off SHARED_HEAD,
 * zero React risk, one stable URL per destination. Where the web has no
 * stable URL for a native destination (Agent Builder lives in a side panel,
 * Settings is a modal, Bookmarks is a sidebar section) the tile SAYS SO in
 * its hint instead of pretending — the gap is visible, which is how it gets
 * closed. Two destinations native has and the web did not: a flat
 * /conversations list and a /announcements page. Both are here.
 * ───────────────────────────────────────────────────────────────────────── */

const { SHARED_HEAD } = require('./kadePages');

/* One tile. `spoken` is the accessible name (pinned to native's spoken
 * label); `title` is the visible short text; `hint` is native's
 * accessibilityHint, rendered as visible small text AND aria-describedby so
 * sighted and screen-reader users get the same sentence. */
function tile({ href, title, spoken, hint, icon, id, hidden }) {
  const hid = `h-${id}`;
  const shown = hidden ? ` id="tile-${id}" style="display:none"` : '';
  return `  <a class="hubitem" href="${href}"${shown} aria-label="${esc(spoken || title)}" aria-describedby="${hid}"><span class="hicon" aria-hidden="true">${icon}</span><span><strong>${esc(title)}</strong><small id="${hid}">${esc(hint)}</small></span></a>`;
}
function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}
function section(title, tiles, extraAttrs = '') {
  return `<h2 id="sec-${title.toLowerCase().replace(/[^a-z]+/g, '-')}"${extraAttrs}>${esc(title)}</h2>\n<nav class="hublist" aria-labelledby="sec-${title.toLowerCase().replace(/[^a-z]+/g, '-')}">\n${tiles.join('\n')}\n</nav>`;
}

/* ── THE MAP, in the iPhone's five-tab order (Oct 29 2026) ─────────────────
 * Kade's yes on the cleanup plan: the web Home had drifted from the phone (no
 * Described video, Arcade or Search; Game Room and Conversation Hall still
 * separate; other section names). The sections are now the phone's tabs, in
 * the phone's order: Talk, Library, Create, Play, More. Wording follows the
 * same plan: "character" on every button, never "agent" or "companion".
 * Source of truth stays native KadeTabPages.swift; when a tab changes there,
 * it changes here to match. */
const TALK = [
  { id: 'spotter', href: '/spotter', title: 'Call your Spotter', spoken: 'Call your Spotter', icon: '👁️',
    hint: 'Starts a live call with your Spotter, who sees through your camera, straight away. The same page sets up your Spotter.' },
  { id: 'chat', href: '/c/new', title: 'Talk to your main character', spoken: 'Talk to your main character', icon: '💬',
    hint: 'Opens a new conversation with your main character.' },
  { id: 'describe', href: '/describe', title: 'Describe', spoken: 'Describe a photo, video, or document', icon: '🖼️',
    hint: 'Words about a photo, a paper or a short clip. Its first button makes a described video: a narrated track you can listen to.' },
  { id: 'transcribe', href: '/transcribe', title: 'Transcribe', spoken: 'Transcribe a voice memo', icon: '🎙️',
    hint: 'Records what you say and turns it into text you can edit, tidy up and share.' },
  { id: 'convos', href: '/conversations', title: 'Your conversations', spoken: 'Your conversations', icon: '🗂️',
    hint: 'Opens your conversation list.' },
];

/* Sep 29 2026: the family history (docs/FAMILY_HISTORY.md). Hidden until
 * /api/kade/family-history/me says this account is family, so nobody else
 * ever sees a door they cannot open. */
const FAMILY_HISTORY = { id: 'familyhistory', href: '/family-history', title: 'Family history', spoken: 'Family history', icon: '🌳', hidden: true,
  hint: 'The family tree, records, graves and stories, said from your own place in the family. Private to the family.' };

const LIBRARY = [
  { id: 'library', href: '/library', title: 'The Library', spoken: 'The Library', icon: '📚',
    hint: 'The family library: books read aloud by a voice you pick, the archive of television, commercials, tapes and radio, described videos, playlists, and a place to submit finds for the shelves.' },
  { id: 'librarian', href: '/c/new?agent_id=agent_o7TKU3lK0Euo0MKgpNpvZ', title: 'Talk to the Librarian', spoken: 'Talk to the Librarian', icon: '🦉',
    hint: 'Mrs. Witherspoon finds books, shows and tapes on the shelves for you.' },
];

/* Described video shows once /api/kade/described-video/config answers, the
 * same rule as the phone's Create tab.
 * Nov 18 2026: the Voice Changer row is there unless KADE_VOICE_CHANGER=0 (read when the
 * server starts; the page itself checks the same switch in routes/kadeVoiceChanger.js),
 * so it can be taken off the menu by changing one setting instead of reverting a deploy. */
const VOICE_CHANGER_ON = String(process.env.KADE_VOICE_CHANGER ?? '').trim() !== '0';
const VOICE_CHANGER = { id: 'voicechanger', href: '/voice-changer', title: 'Voice Changer', spoken: 'The Voice Changer', icon: '🎭',
  hint: 'Record or upload a voice or a song, then flick through thousands of voices, places and devices, or build your own rack of effects. It all runs on your own device, free.' };
const CREATE = [
  { id: 'soundbooth', href: '/sound-booth', title: 'Sound Booth', spoken: 'The Sound Booth', icon: '🎙️',
    hint: 'Write something and have it performed. One actor with real acting on Kade’s own machine, or a whole scene with several voices, music and sound effects.' },
  ...(VOICE_CHANGER_ON ? [VOICE_CHANGER] : []),
  { id: 'creations', href: '/my-creations', title: 'My Creations', spoken: 'My Creations', icon: '🎨',
    hint: "Every picture, video, and song you've made — play them, save them, or put them on the family Wall of Fame." },
  { id: 'wall', href: '/wall-of-fame', title: 'Wall of Fame', spoken: 'Wall of Fame', icon: '🏆',
    hint: 'Creations the whole family chose to share, newest first.' },
  { id: 'builder', href: '/agent-builder', title: 'Character Builder', spoken: 'Character Builder', icon: '🛠️',
    hint: 'Create or edit your own characters.' },
  { id: 'prompts', href: '/prompts/new', title: 'Prompts', spoken: 'The Prompt Library', icon: '⭐',
    hint: 'Saved prompts you can drop into a fresh chat pre-typed, plus a form to save new ones.' },
  { id: 'describedvideo', href: '/described-video', title: 'Described video', spoken: 'Make a described video', icon: '🎬', hidden: true,
    hint: 'A narrator describes what happens on screen in the pauses, keeping the actors, music and sound. The price is said before anything is spent.' },
];

const PLAY = [
  { id: 'parlor', href: '/parlor', title: 'The Parlor', spoken: 'The Parlor', icon: '🎲',
    hint: 'Every game on a menu — play your own cards with buttons, seat characters if you want company, and a house narrator calls the table. Reverie and the Game Room standings are inside.' },
  { id: 'clubhouse', href: '/clubhouse', title: "Kade's Clubhouse", spoken: "Kade's Clubhouse", icon: '🔊',
    hint: 'Live family voice rooms with a shared jukebox anyone can drive, private Hotel rooms with passcodes, and character guests you can invite in.' },
  { id: 'debate', href: '/debate-room', title: 'Debate Room', spoken: 'Debate Room', icon: '🗣️',
    hint: 'Set a topic, cast 2 to 6 characters, and let them go back and forth. Also reaches the Conversation Hall.' },
  { id: 'matchmaker', href: '/matchmaker', title: 'Matchmaker', spoken: 'Matchmaker', icon: '💘',
    hint: 'Five quick questions, then three characters who might be a good fit.' },
  { id: 'arcade', href: '/help', title: 'Arcade', spoken: 'The Arcade, in the phone apps', icon: '🕹️',
    hint: 'Old console games made to play by ear, by touch, keyboard or controller. The Arcade plays in the iPhone and Android apps; this opens Help.' },
  { id: 'marketplace', href: '/agents', title: 'Marketplace', spoken: 'The Marketplace', icon: '🏪',
    hint: "Meet every character by category, hear who's who, start talking to anyone — and publish your own." },
];

const MORE = [
  { id: 'search', href: '/search', title: 'Search', spoken: 'Search your conversations', icon: '🔍',
    hint: 'Finds words in your conversations. To search the shelves, use the Library.' },
  { id: 'alerts', href: '/notifications', title: 'Alerts', spoken: 'Alerts', icon: '🔔',
    hint: 'Your recent reminders and check-ins, and how they reach you.' },
  { id: 'announce', href: '/announcements', title: 'Announcements', spoken: 'Announcements', icon: '📣',
    hint: "What's New announcements from Kade-AI, full text, newest first." },
  { id: 'agentwork', href: '/agent-work', title: 'Saved replies', spoken: 'Saved replies', icon: '📋',
    hint: 'Replies saved after a dropped connection, and your recent requests.' },
  { id: 'bookmarks', href: '/bookmarks', title: 'Bookmarks', spoken: 'Bookmarks', icon: '🔖',
    hint: 'Your tagged conversations, gathered by bookmark — tag any conversation from the conversation list.' },
  { id: 'settings', href: '/settings', title: 'Settings', spoken: 'Settings', icon: '⚙️',
    hint: 'Speech, accessibility, and pronunciation dictionary settings.' },
  { id: 'help', href: '/help', title: 'Help', spoken: 'Help', icon: '❓',
    hint: 'Where everything is and how it works, section by section.' },
  /* Sep 5 2026 (Part 132.2): Kade-AI 2.0 is on the App Store. The tile points
   * at the listing itself so nobody has to search; Android has its own page. */
  { id: 'app', href: 'https://apps.apple.com/app/id6791024001', title: 'Get the iPhone app', spoken: 'Get the iPhone app, on the App Store', icon: '📱',
    hint: 'Kade-AI is on the App Store. Same sign-in as here. Android phone? See Help, The Android App.' },
];

/* Her call (Sep 2 2026): where the web has something native lacks, it sits on
 * a "Web only" shelf at the bottom so the gap is visible instead of hidden. The
 * Game Room (inside the Parlor), the Conversation Hall (inside the Debate Room)
 * and the second Spotter tile left this shelf on Oct 29 2026. Skills and
 * Projects (nobody has used either) moved into a closed Power tools group. */
const WEB_ONLY = [
  { id: 'you', href: '/you', title: 'You', spoken: 'You: change your password, notifications, logbook, morning brief, your data', icon: '👤',
    hint: 'Change your password, notifications and reminders, your logbook, the morning brief, the pronunciation dictionary, and a download of everything that is yours.' },
  { id: 'memories', href: '/memories', title: 'Memories', spoken: 'Memories', icon: '🧠',
    hint: 'The cards your characters keep about you. Read, edit, or delete any of them.' },
  { id: 'files', href: '/files', title: 'Files', spoken: 'Files', icon: '📎',
    hint: 'Everything you have uploaded, and what each character can read.' },
  { id: 'calls', href: '/calls', title: 'Calls', spoken: 'Calls', icon: '📞',
    hint: 'Your phone-call history with your characters, and the numbers registered to call in.' },
  { id: 'feed', href: '/feed-the-server', title: 'Feed the Server', spoken: 'Feed the Server', icon: '💳',
    hint: 'See your usage and balance, and chip in to keep this running.' },
];

const POWER_TOOLS = [
  { id: 'skills', href: '/skills', title: 'Skills', spoken: 'Skills', icon: '📜',
    hint: 'Reusable instructions your characters can be handed.' },
  { id: 'projects', href: '/projects', title: 'Projects', spoken: 'Projects', icon: '🗃️',
    hint: 'Group conversations and files around one piece of work.' },
];

const ADMIN = [
  { id: 'publish', href: '/publish', title: 'Publish on my website', icon: '📺',
    hint: 'Choose finished recordings for the public Watch and Listen pages. This is separate from the family library.' },
  { id: 'usage', href: '/usage-dashboard', title: 'Admin dashboard', spoken: 'Admin dashboard', icon: '📊',
    hint: 'Usage and spending, feedback reports, and activity logs. Only admin accounts see this.' },
  { id: 'feedback', href: '/feedback-dashboard', title: 'Feedback reports', spoken: 'Feedback reports', icon: '📝',
    hint: 'Bug reports and suggestions from the family, with their status.' },
  { id: 'logs', href: '/logs', title: 'Activity logs', spoken: 'Activity logs', icon: '🧾',
    hint: 'Who talked to whom, read-only, for support.' },
  { id: 'access', href: '/access-requests', title: 'Access requests', spoken: 'Access requests', icon: '🚪',
    hint: 'People asking to join. Approve or deny.' },
];

const homeHtml = `<!doctype html><html lang="en"><head><title>Home — Kade-AI</title>${SHARED_HEAD}
<style>
  /* Color and depth belong to this page; navigation order and names remain
     the same map as native. No extra focus stops, assets, or running effects. */
  body { background: #f7f5fa; }
  .home-welcome { padding: 1.35rem 1.5rem; border: 1px solid #d9cfe6; border-radius: 20px; background: radial-gradient(ellipse at top right, #eadbf8, transparent 68%), #fff; }
  .home-brand { display: block; color: #634181; font-size: .78rem; font-weight: 750; letter-spacing: .14em; margin-bottom: .35rem; }
  .home-welcome h1 { color: #342245; font-size: 2rem; }
  .home-welcome p { margin-bottom: 0; opacity: 1; color: #575064; }
  main > h2 { color: #4e365f; padding-inline-start: .7rem; border-inline-start: 4px solid #9470b7; }
  main nav.hublist { --home-accent: #72518e; --home-tint: #efe6f7; }
  main nav[aria-labelledby="sec-talk"] { --home-accent: #74519a; --home-tint: #eee3fa; }
  main nav[aria-labelledby="sec-library"] { --home-accent: #2f5f8f; --home-tint: #e2ecf7; }
  main nav[aria-labelledby="sec-create"] { --home-accent: #246d69; --home-tint: #e2f2ee; }
  main nav[aria-labelledby="sec-play"] { --home-accent: #9a4a6a; --home-tint: #f8e4ec; }
  main nav[aria-labelledby="sec-more"] { --home-accent: #8a5934; --home-tint: #faf0df; }
  details.power { margin-top: 1rem; }
  details.power summary { cursor: pointer; font-weight: 650; padding: .6rem 0; min-height: 44px; }
  details.power summary:focus-visible { outline: 3px solid #5b2e85; outline-offset: 3px; }
  main a.hubitem { border-color: #dfd9e7; border-inline-start: 4px solid var(--home-accent); box-shadow: 0 2px 8px #33214608; }
  main a.hubitem > span:last-child { min-width: 0; overflow-wrap: anywhere; }
  main a.hubitem .hicon { display: grid; place-items: center; width: 2.7rem; height: 2.7rem; border-radius: 12px; background: var(--home-tint); font-size: 1.4rem; }
  main a.hubitem small { opacity: 1; color: #5a5364; }
  main a.hubitem:focus-visible { outline: 3px solid #5b2e85; outline-offset: 3px; }
  @media (max-width: 400px) {
    .home-welcome { padding: 1rem; }
    main a.hubitem { padding: .85rem .7rem; gap: .65rem; }
    main a.hubitem .hicon { width: 2.2rem; height: 2.2rem; }
  }
  @media (prefers-color-scheme: dark) {
    body { background: #18151e; }
    .home-welcome { background: radial-gradient(ellipse at top right, #443051, transparent 70%), #221c2b; border-color: #675078; }
    .home-brand { color: #d4b2ed; }
    .home-welcome h1, main > h2 { color: #f0e1fa; }
    .home-welcome p, main a.hubitem small { color: #c9c1d2; }
    main a.hubitem { background: #231e2b; border-color: #54445f; border-inline-start-color: var(--home-accent); }
    main nav.hublist { --home-accent: #b68bd6; --home-tint: #40304c; }
    main nav[aria-labelledby="sec-talk"] { --home-accent: #b68bd6; --home-tint: #40304c; }
    main nav[aria-labelledby="sec-library"] { --home-accent: #8cb4e0; --home-tint: #22344a; }
    main nav[aria-labelledby="sec-create"] { --home-accent: #77bdb0; --home-tint: #203d39; }
    main nav[aria-labelledby="sec-play"] { --home-accent: #e09ab8; --home-tint: #47283a; }
    main nav[aria-labelledby="sec-more"] { --home-accent: #d7aa74; --home-tint: #443529; }
    details.power summary:focus-visible { outline-color: #e5b9ff; }
    main a.hubitem:focus-visible { outline-color: #e5b9ff; }
  }
  @media (prefers-contrast: more) {
    .home-welcome, main a.hubitem { border-width: 2px; box-shadow: none; }
    main a.hubitem { border-inline-start-width: 4px; }
  }
  @media (forced-colors: active) {
    body, .home-welcome, main a.hubitem { background: Canvas; color: CanvasText; }
    .home-brand, .home-welcome h1, .home-welcome p, main > h2, main a.hubitem small { color: CanvasText; }
    main a.hubitem, .home-welcome { border-color: CanvasText; box-shadow: none; }
    main a.hubitem:focus-visible { outline-color: Highlight; }
  }
  .acct { margin: .25rem 0 0; }
  #adminSec, #adminNav { display: none; }
  button.signout { font: inherit; font-weight: 600; color: #8a1f1f; background: #fff; border: 1px solid #c0392b; border-radius: 10px; padding: .8rem 1.3rem; margin-top: 1.25rem; cursor: pointer; }
  button.signout:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
  @media (prefers-color-scheme: dark) { button.signout { background: #1e2127; color: #ff8f80; border-color: #7a2c22; } }
</style>
</head>
<body>
<main>
<header class="home-welcome">
<span class="home-brand" aria-hidden="true">KADE MURDOCK</span>
<h1>Your home</h1>
<p class="muted">Read, watch, listen, make something, or spend time together.</p>
<p><a href="/">Visit Kade’s public website</a></p>
</header>

<h2 id="sec-account">Your account</h2>
<p class="acct" id="acctEmail" aria-live="polite">Checking who you are…</p>

${section('Talk', TALK.map(tile))}

${section('Library', [...LIBRARY.map(tile), tile(FAMILY_HISTORY)])}

${section('Create', CREATE.map(tile))}

${section('Play', PLAY.map(tile))}

${section('More', MORE.map(tile))}

${section('Web only', WEB_ONLY.map(tile))}
<p class="muted" style="margin-top:-.25rem;font-size:.9rem">These are on the website and not in the iPhone app yet. When one comes to the app, it moves up into the list above.</p>
<details class="power"><summary>Power tools</summary>
<nav class="hublist" aria-label="Power tools">
${POWER_TOOLS.map(tile).join('\n')}
</nav>
</details>

<h2 id="adminSec">Admin</h2>
<nav class="hublist" id="adminNav" aria-labelledby="adminSec">
${ADMIN.map(tile).join('\n')}
</nav>

<button class="signout" id="signout" aria-describedby="signoutHint">Sign out</button>
<p class="muted" id="signoutHint" style="font-size:.85rem">Signs you out and clears your saved session on this device.</p>
</main>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
<script>
(async function(){
  var t = await getToken();
  if(!t){ location.replace('/login?redirect_to=%2Fhome'); return; }
  try{
    var r = await apiGet('/api/user', t); if(r.ok){ var u = await r.json();
      document.getElementById('acctEmail').textContent = u.email || u.username || 'Signed in';
      if(u.role === 'ADMIN'){ document.getElementById('adminSec').style.display=''; document.getElementById('adminNav').style.display=''; }
    }
  }catch(e){}
  apiGet('/api/kade/described-video/config', t).then(function(r){
    if(r.ok){ document.getElementById('tile-describedvideo').style.display=''; }
  }).catch(function(){});
  apiGet('/api/kade/family-history/me', t).then(function(fh){ return fh.ok ? fh.json() : null; }).then(function(fj){
    if(fj && fj.access){ document.getElementById('tile-familyhistory').style.display=''; }
    else return apiGet('/api/kade/family-history/archives', t).then(function(r){ return r.ok ? r.json() : null; }).then(function(catalog){
      if(catalog && Array.isArray(catalog.archives) && catalog.archives.length){ document.getElementById('tile-familyhistory').style.display=''; }
    });
  }).catch(function(){});
  document.getElementById('signout').addEventListener('click', async function(){
    this.disabled = true; this.textContent = 'Signing out…';
    try{ await fetch('/api/auth/logout', {method:'POST', credentials:'include', headers:{'Authorization':'Bearer '+t}}); }catch(e){}
    location.href = '/login';
  });
})();
</script>
</body></html>`;

/* ── /conversations — the flat list native has and the web did not ──────── */
const conversationsHtml = `<!doctype html><html lang="en"><head><title>Your conversations — Kade-AI</title>${SHARED_HEAD}
<style>
  ul.convos { list-style: none; padding: 0; margin: 1rem 0; display: grid; gap: .5rem; }
  ul.convos a { display: block; background: #fff; border: 1px solid #e3e6ea; border-radius: 12px; padding: .9rem 1.1rem; text-decoration: none; color: inherit; }
  ul.convos a:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
  ul.convos strong { display: block; font-size: 1.05rem; }
  ul.convos small { display: block; opacity: .7; margin-top: .15rem; }
  @media (prefers-color-scheme: dark) { ul.convos a { background: #1e2127; border-color: #2c2f37; } }
  button.more { font: inherit; font-weight: 600; padding: .8rem 1.3rem; border-radius: 10px; border: 1px solid #b9bfc9; background: #fff; cursor: pointer; }
  @media (prefers-color-scheme: dark) { button.more { background: #242830; color: #e7e9ee; border-color: #3a3f49; } }
  button.more:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
</style>
</head>
<body>
<main>
<a class="back" href="/home">&larr; Home</a>
<h1>Your conversations</h1>
<p class="muted">Newest first. Open one to keep talking. <a href="/c/new">Start a new one</a>.</p>
<div id="status" class="muted" aria-live="polite">Loading…</div>
<ul class="convos" id="list" aria-label="Conversations"></ul>
<button class="more" id="more" style="display:none">Load more</button>
</main>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
<script>
(async function(){
  var t = await getToken();
  var status = document.getElementById('status'), list = document.getElementById('list'), more = document.getElementById('more');
  if(!t){ status.textContent = 'Not signed in.'; return; }
  var cursor = null, total = 0;
  function when(s){ try{ var d = new Date(s); var now = new Date(); var diff = (now - d)/36e5; if(diff < 24) return d.toLocaleTimeString([], {hour:'numeric', minute:'2-digit'}) + ' today'; if(diff < 48) return 'yesterday'; return d.toLocaleDateString([], {month:'short', day:'numeric'}); }catch(e){ return ''; } }
  async function page(){
    more.disabled = true;
    var url = '/api/convos?limit=30' + (cursor ? '&cursor=' + encodeURIComponent(cursor) : '');
    var r = await apiGet(url, t);
    if(!r.ok){ status.textContent = 'Could not load your conversations (server said ' + r.status + ').'; return; }
    var j = await r.json();
    var rows = j.conversations || [];
    for (var i=0;i<rows.length;i++){ var c = rows[i]; var li = document.createElement('li'); var a = document.createElement('a'); a.href = '/c/' + encodeURIComponent(c.conversationId);
      var s = document.createElement('strong'); s.textContent = c.title || 'Untitled'; var sm = document.createElement('small'); sm.textContent = when(c.updatedAt || c.createdAt); a.appendChild(s); a.appendChild(sm); li.appendChild(a); list.appendChild(li); }
    total += rows.length; cursor = j.nextCursor || null;
    status.textContent = total ? (total + ' conversation' + (total===1?'':'s') + (cursor ? ' so far' : '')) : 'No conversations yet.';
    more.style.display = cursor ? '' : 'none'; more.disabled = false;
  }
  more.addEventListener('click', page);
  await page();
})();
</script>
</body></html>`;

/* ── /announcements — native's Announcements screen, on the web ─────────── */
const announcementsHtml = `<!doctype html><html lang="en"><head><title>Announcements — Kade-AI</title>${SHARED_HEAD}</head>
<body>
<main>
<a class="back" href="/home">&larr; Home</a>
<h1>Announcements</h1>
<p class="muted">What's New notes sent to the family, full text, newest first.</p>
<div id="status" class="muted" aria-live="polite">Loading…</div>
<div id="list"></div>
</main>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
<script>
(async function(){
  var t = await getToken(); var status = document.getElementById('status'), list = document.getElementById('list');
  if(!t){ status.textContent = 'Not signed in.'; return; }
  try{
    var r = await apiGet('/api/kade/announcements?limit=50', t);
    if(!r.ok){ status.textContent = 'Could not load announcements (server said ' + r.status + ').'; return; }
    var j = await r.json(); var rows = j.broadcasts || j.rows || j.items || (Array.isArray(j) ? j : []);
    if(!rows.length){ status.textContent = 'Nothing yet.'; return; }
    status.textContent = rows.length + ' announcement' + (rows.length===1?'':'s') + '.';
    rows.forEach(function(b){ var card = document.createElement('article'); card.className = 'card'; var h = document.createElement('h2'); h.style.marginTop = '0';
      var d = b.ts || b.at || b.createdAt; h.textContent = (b.title || 'Kade-AI') + (d ? ' — ' + new Date(d).toLocaleString([], {dateStyle:'medium', timeStyle:'short'}) : '');
      var p = document.createElement('p'); p.textContent = b.body || b.text || b.message || ''; card.appendChild(h); card.appendChild(p);
      if(b.kadeRoute === 'agent-chat' && /^agent_[A-Za-z0-9_-]{1,100}$/.test(b.kadeAgentId || '')){
        var link=document.createElement('a'); link.textContent='Chat with ' + (b.agentName || 'this character');
        link.href='/c/new?agent_id=' + encodeURIComponent(b.kadeAgentId); link.style.minHeight='44px'; link.style.display='inline-flex'; link.style.alignItems='center'; card.appendChild(link);
      }
      list.appendChild(card); });
  }catch(e){ status.textContent = 'Could not load announcements.'; }
})();
</script>
</body></html>`;

module.exports = { homeHtml, conversationsHtml, announcementsHtml };
