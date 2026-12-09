/* Self-contained HTML for the usage dashboard + "Usage & Balance" page (renamed from "Feed the Server", July 16 2026).
 * No server-side auth: client JS fetches a token from /api/auth/refresh (the
 * same httpOnly refresh-cookie flow the SPA uses on boot), then calls the
 * gated /api/kade APIs. Fully static — no server-side interpolation. */

const SHARED_HEAD = `
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
  :root { color-scheme: light dark; }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    /* KADE: safe-area padding keeps these pages clear of the iOS clock and
       home indicator when opened inside the standalone PWA (same bug family
       as the chat header clock overlap) */
    padding: calc(1.25rem + env(safe-area-inset-top, 0px)) 1.25rem calc(1.25rem + env(safe-area-inset-bottom, 0px));
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    line-height: 1.5; color: #16181d; background: #f6f7f9;
    max-width: 880px; margin-left: auto; margin-right: auto;
  }
  @media (prefers-color-scheme: dark) {
    body { color: #e7e9ee; background: #14161a; }
    .card { background: #1e2127 !important; border-color: #2c2f37 !important; }
    a.btn { background: #1f7a49 !important; }
    th { background: #24272f !important; }
    tr:nth-child(even) td { background: #1b1e24 !important; }
  }
  @media (prefers-contrast: more) {
    .muted { opacity: 1; }
    .card { border-width: 2px; }
  }
  h1 { font-size: 1.6rem; margin: 0 0 .25rem; }
  h2 { font-size: 1.15rem; margin: 1.5rem 0 .5rem; }
  .muted { opacity: .75; }
  .card {
    background: #fff; border: 1px solid #e3e6ea; border-radius: 14px;
    padding: 1.1rem 1.2rem; margin: 1rem 0;
  }
  .big { font-size: 2.6rem; font-weight: 700; line-height: 1.1; margin: .2rem 0; }
  a.btn {
    display: inline-block; background: #1f7a49; color: #fff; text-decoration: none;
    font-weight: 600; padding: .8rem 1.3rem; border-radius: 10px; margin-top: .6rem;
  }
  a.btn:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
  table { border-collapse: collapse; width: 100%; margin-top: .5rem; font-size: .95rem; }
  th, td { text-align: left; padding: .5rem .6rem; border-bottom: 1px solid #e3e6ea; }
  th { background: #eef1f4; }
  td.num, th.num { text-align: right; font-variant-numeric: tabular-nums; }
  .status { padding: .75rem 1rem; border-radius: 10px; background: #fff6da; color: #6b5500; }
  .err { background: #ffe3e3; color: #8a1f1f; }
  dl.kv { display: grid; grid-template-columns: auto 1fr; gap: .35rem 1rem; margin: .5rem 0 0; }
  dl.kv dt { opacity: .8; }
  dl.kv dd { margin: 0; text-align: right; font-variant-numeric: tabular-nums; }
  footer { margin-top: 2rem; font-size: .85rem; }
  a.back { display:inline-block; margin:0 0 .25rem; padding:.65rem .75rem .65rem 0; font-weight:600; text-decoration:none; color:#1d55d0; }
  @media (prefers-color-scheme: dark) { a.back { color: #93c5fd; } }
  a.back:focus-visible { outline:3px solid #ffbf47; outline-offset:2px; }
  /*KADE-TABS-CSS*/
  /* ONE TAB BAR, THE PHONE'S (Nov 10 2026): Talk, Library, Create, Play, More.
     The tab you are in is marked three ways that do not depend on colour: a thick bar along its
     top, heavier letters and an underlined name (plus the colour). Screen readers get
     aria-current. This block is also what /kade-tabbar.js hands to pages without this head. */
  body { padding-bottom: calc(96px + env(safe-area-inset-bottom, 0px)) !important; }
  nav.kadetabs { position: fixed; left: 0; right: 0; bottom: 0; z-index: 60; display: flex; background: #ffffff; border-top: 1px solid #d9dde3; padding-bottom: env(safe-area-inset-bottom, 0px); box-shadow: 0 -2px 10px rgba(0,0,0,.06); }
  nav.kadetabs a { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 3px; padding: 6px 2px 10px; min-height: 56px; text-decoration: none; color: #4d5462; font-size: .8rem; font-weight: 600; border-top: 4px solid transparent; }
  nav.kadetabs a .ic { font-size: 1.45rem; line-height: 1; }
  nav.kadetabs a[aria-current] { color: #1d55d0; border-top-color: #1d55d0; font-weight: 800; }
  nav.kadetabs a[aria-current] .tx { text-decoration: underline; text-decoration-thickness: 2px; text-underline-offset: 3px; }
  nav.kadetabs a:focus-visible { outline: 3px solid #1d55d0; outline-offset: -3px; }
  @media (prefers-color-scheme: dark) {
    nav.kadetabs { background: #1a1d23; border-top-color: #2c2f37; }
    nav.kadetabs a { color: #aab2c2; }
    nav.kadetabs a[aria-current] { color: #8fbcff; border-top-color: #8fbcff; }
    nav.kadetabs a:focus-visible { outline-color: #ffbf47; }
  }
  @media (prefers-contrast: more) { nav.kadetabs a { color: #2a303b; } }
  @media (prefers-contrast: more) and (prefers-color-scheme: dark) { nav.kadetabs a { color: #e7e9ee; } }
  @media (forced-colors: active) { nav.kadetabs a[aria-current] { border-top-color: Highlight; } }
  /*KADE-TABS-CSS-END*/
  nav.hublist { display: grid; gap: .6rem; margin-top: 1rem; }
  a.hubitem { display: flex; align-items: center; gap: .9rem; background: #fff; border: 1px solid #e3e6ea; border-radius: 14px; padding: 1rem 1.1rem; text-decoration: none; color: inherit; }
  a.hubitem:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
  a.hubitem .hicon { font-size: 1.6rem; line-height: 1; flex: none; }
  a.hubitem strong { display: block; font-size: 1.08rem; }
  a.hubitem small { display: block; opacity: .7; font-size: .88rem; margin-top: .1rem; }
  @media (prefers-color-scheme: dark) {
    a.hubitem { background:#1e2127; border-color:#2c2f37; }
  }
  /* KADE session 22 polish (July 21 2026): micro-interactions + gentle
     entrances for sighted eyes. Every rule that MOVES lives inside
     prefers-reduced-motion: no-preference, so reduced-motion users get the
     exact static page that shipped before this block existed. The AA
     palette from the July 21 contrast pass is untouched; hover cues that
     are pure color/shadow (not motion) apply everywhere. */
  a.btn:hover { box-shadow: 0 3px 10px rgba(0,0,0,.22); }
  a.hubitem:hover { border-color: #1d55d0; box-shadow: 0 2px 8px rgba(0,0,0,.10); }
  @media (prefers-color-scheme: dark) {
    a.hubitem:hover { border-color: #6ea8ff; }
  }
  @media (prefers-contrast: more) {
    a.btn:hover, a.hubitem:hover { box-shadow: none; }
  }
  @media (prefers-reduced-motion: no-preference) {
    a.btn, a.hubitem, nav.kadetabs a, a.back {
      transition: transform .15s ease, box-shadow .2s ease, border-color .15s ease;
    }
    a.btn:hover, a.hubitem:hover { transform: translateY(-1px); }
    a.btn:active, a.hubitem:active, nav.kadetabs a:active { transform: scale(.985); }
    @keyframes kadeRise {
      from { opacity: 0; transform: translateY(5px); }
      to { opacity: 1; transform: none; }
    }
    .card, a.hubitem { animation: kadeRise .28s ease-out both; }
    .card:nth-of-type(2), nav.hublist a.hubitem:nth-child(2) { animation-delay: .05s; }
    .card:nth-of-type(3), nav.hublist a.hubitem:nth-child(3) { animation-delay: .1s; }
    .card:nth-of-type(n+4), nav.hublist a.hubitem:nth-child(n+4) { animation-delay: .14s; }
  }
</style>
<script>
  function money(n){ n = Number(n)||0; if(n>0 && n<0.01){ return '$'+n.toFixed(4); } return '$'+n.toFixed(2); }
  /* ~1,000 characters of text ~= one minute of spoken audio. */
  function listenTime(chars){ var m = Math.round((Number(chars)||0)/1000); if(m < 1){ return 'under a minute'; } if(m < 120){ return m + ' minutes'; } return (Math.round(m/6)/10) + ' hours'; }
  function num(n){ return (Number(n)||0).toLocaleString('en-US'); }
  async function getToken(){
    try{
      const r = await fetch('/api/auth/refresh', {method:'POST', credentials:'include', headers:{'Content-Type':'application/json'}, body:'{}'});
      if(!r.ok) return null;
      const j = await r.json();
      return j && j.token ? j.token : null;
    }catch(e){ return null; }
  }
  async function apiGet(path, token){
    const r = await fetch(path, {headers:{'Authorization':'Bearer '+token}});
    return r;
  }
  const _dlCache = {};
  function isIOS(){
    return /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  async function fetchAssetBlob(id, kind, token){
    const r = await fetch('/api/kade/asset-download/' + id, {headers:{'Authorization':'Bearer '+token}});
    if(!r.ok){ throw new Error('HTTP '+r.status); }
    const disp = r.headers.get('Content-Disposition') || '';
    const m = disp.match(/filename="([^"]+)"/);
    const name = m ? m[1] : ('kade-ai-' + kind + (kind === 'video' ? '.mp4' : '.png'));
    const blob = await r.blob();
    return { blob: blob, name: name };
  }
  /* iPhone/iPad: downloads don't land in a Downloads folder like desktop —
   * the native SHARE SHEET is how media gets saved (Save Video → Photos).
   * navigator.share must run on a fresh tap, so iOS is a two-tap flow:
   * tap 1 fetches ("Getting your video…"), tap 2 opens the share sheet. */
  async function downloadAsset(id, kind, btn, statusEl, token){
    const prev = btn.getAttribute('data-label') || btn.textContent;
    btn.setAttribute('data-label', prev);
    if(isIOS()){
      const cached = _dlCache[id];
      if(cached){
        try{
          const file = new File([cached.blob], cached.name, { type: cached.blob.type || (kind === 'video' ? 'video/mp4' : 'image/png') });
          if(navigator.canShare && navigator.canShare({ files: [file] }) && navigator.share){
            await navigator.share({ files: [file] });
            if(statusEl){ statusEl.textContent = 'Share sheet opened — choose Save ' + (kind === 'video' ? 'Video' : 'Image') + ' to keep it in your Photos.'; }
          } else {
            const url = URL.createObjectURL(cached.blob);
            window.open(url, '_blank');
            if(statusEl){ statusEl.textContent = 'Opened in a new tab — use the share button there to save it.'; }
          }
        }catch(e){
          if(statusEl && e && e.name !== 'AbortError'){ statusEl.textContent = 'Could not open the share sheet — try tapping Save again.'; }
        }
        return;
      }
      btn.disabled = true; btn.textContent = 'Getting your ' + kind + '…';
      if(statusEl){ statusEl.textContent = 'Getting your ' + kind + ' ready — one moment…'; }
      try{
        _dlCache[id] = await fetchAssetBlob(id, kind, token);
        btn.textContent = 'Save to device';
        btn.setAttribute('aria-label', 'Ready! Tap again to open the share sheet and save this ' + kind);
        if(statusEl){ statusEl.textContent = 'Ready! Tap "Save to device" to open the share sheet, then choose Save ' + (kind === 'video' ? 'Video' : 'Image') + '.'; }
      }catch(e){
        btn.textContent = prev;
        if(statusEl){ statusEl.textContent = 'Download failed — try again in a moment.'; }
      }
      btn.disabled = false;
      return;
    }
    btn.disabled = true; btn.textContent = 'Downloading…';
    if(statusEl){ statusEl.textContent = 'Downloading your ' + kind + ' — hang tight…'; }
    try{
      const got = await fetchAssetBlob(id, kind, token);
      const url = URL.createObjectURL(got.blob);
      const a = document.createElement('a');
      a.href = url; a.download = got.name;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function(){ URL.revokeObjectURL(url); }, 30000);
      if(statusEl){ statusEl.textContent = 'Downloaded! Check your files for ' + got.name + '.'; }
    }catch(e){
      if(statusEl){ statusEl.textContent = 'Download failed — try again in a moment.'; }
    }
    btn.disabled = false; btn.textContent = prev;
  }
  async function apiPost(path, token, body){
    const r = await fetch(path, {method:'POST', headers:{'Authorization':'Bearer '+token, 'Content-Type':'application/json'}, body: JSON.stringify(body||{})});
    return r;
  }
  /*KADE-TABS-JS*/
  (function(){
    /* ONE TAB BAR, THE PHONE'S (Nov 10 2026, her yes on the Library and design review): Talk,
       Library, Create, Play, More, in the phone's order and words. Library opens the Library's
       front desk; the other four open their section of Home, which carries the phone's map
       (Alerts and You are under More, as on the phone).
       The tab whose section holds this page is marked aria-current="true"; a tab that IS this
       exact page (the Library's front desk, or Home at that section) is aria-current="page".
       Arriving at a section of Home puts focus on that section's heading, so a screen reader
       starts reading there instead of at the top of Home. */
    var TABS = [['talk','/home#sec-talk','Talk','💬'],['library','/library','Library','📚'],['create','/home#sec-create','Create','🎨'],['play','/home#sec-play','Play','🎲'],['more','/home#sec-more','More','☰']];
    var HOMES = {
      talk: ['/c','/conversations','/spotter','/describe','/transcribe'],
      library: ['/library','/reading-room','/family-history'],
      create: ['/sound-booth','/my-creations','/wall-of-fame','/agent-builder','/prompts','/described-video'],
      play: ['/parlor','/clubhouse','/lounge','/debate-room','/conversation-hall','/game-room','/matchmaker','/agents','/world']
    };
    function kadeTabNow(){
      var path = location.pathname;
      if (path.length > 1 && path.charAt(path.length-1) === '/') path = path.slice(0, -1);
      if (!path || path === '/') return { tab: 'talk', exact: false };
      if (path === '/home') {
        if (location.hash.indexOf('#sec-') !== 0) return { tab: 'talk', exact: false };
        var sec = location.hash.slice(5);
        if (sec === 'library') return { tab: 'library', exact: false };
        if (sec === 'talk' || sec === 'create' || sec === 'play' || sec === 'more') return { tab: sec, exact: true };
        return { tab: 'more', exact: false };
      }
      for (var name in HOMES) {
        for (var i = 0; i < HOMES[name].length; i++) {
          var root = HOMES[name][i];
          if (path === root || path.indexOf(root + '/') === 0) return { tab: name, exact: path === '/library' && !location.search };
        }
      }
      return { tab: 'more', exact: false };
    }
    function kadeMarkTabs(nav){
      var now = kadeTabNow(), links = nav.querySelectorAll('a');
      for (var i = 0; i < links.length; i++) {
        if (links[i].getAttribute('data-tab') === now.tab) links[i].setAttribute('aria-current', now.exact ? 'page' : 'true');
        else links[i].removeAttribute('aria-current');
      }
    }
    function kadeLandOnSection(){
      if (location.pathname.indexOf('/home') !== 0 || location.hash.indexOf('#sec-') !== 0) return;
      var heading = document.getElementById(location.hash.slice(1));
      if (!heading) return;
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      try { heading.focus(); } catch(e) {}
    }
    function kadeBuildTabs(){
      if (document.querySelector('nav.kadetabs')) return;
      if (!document.body) return;
      var nav = document.createElement('nav');
      nav.className = 'kadetabs';
      nav.setAttribute('aria-label','Main navigation');
      for (var i=0;i<TABS.length;i++){
        var it = TABS[i];
        var a = document.createElement('a');
        a.href = it[1];
        a.setAttribute('data-tab', it[0]);
        var ic = document.createElement('span'); ic.className='ic'; ic.setAttribute('aria-hidden','true'); ic.textContent = it[3];
        var tx = document.createElement('span'); tx.className='tx'; tx.textContent = it[2];
        a.appendChild(ic); a.appendChild(tx);
        nav.appendChild(a);
      }
      kadeMarkTabs(nav);
      document.body.appendChild(nav);
      window.addEventListener('hashchange', function(){ kadeMarkTabs(nav); kadeLandOnSection(); });
      kadeLandOnSection();
    }
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', kadeBuildTabs); } else { kadeBuildTabs(); }
  })();
  /*KADE-TABS-END*/
</script>`;

const feedHtml = `<!doctype html><html lang="en"><head><title>Usage & Balance</title>${SHARED_HEAD}</head>
<body>
  <p><a class="back" href="/c/new" aria-label="Back to chat">&larr; Back to chat</a></p>
  <h1>Usage &amp; Balance</h1>
  <p class="muted">Your account starts with <strong>$10 of credit</strong> loaded by Kade. <span id="contribNote">Model usage includes a contribution toward running the platform; the server-cost line below shows the current multiplier alongside your estimated cost. Metered extras such as pictures, videos, songs, picture and library descriptions, and phone calls also draw from your balance, with the same contribution.</span> Described video has its own price, shown before it starts. <strong>Ordinary chat speech is included in Kade's voice plan</strong>. Top up below when you need more credit.</p>

  <div id="status" class="status" role="status" aria-live="polite">Loading your usage…</div>

  <main id="content" hidden>
    <div class="card" aria-labelledby="tabhead">
      <h2 id="tabhead" style="margin-top:0">Your balance</h2>
      <div class="big" id="suggested" aria-live="polite">$0.00</div>
      <p class="muted" id="tabnote">That's what you have left to spend. Chat barely touches it — pictures, phone calls, and video draw it down faster.</p>
      <a class="btn" id="donate" href="#" target="_blank" rel="noopener">Top up via PayPal</a>
      <p class="muted" style="font-size:.85rem;margin-top:.6rem">Any amount works. <strong>Put your name in the PayPal note</strong> so Kade knows whose balance to load — it's added to your account, usually the same day.</p>
    </div>

    <div class="card">
      <h2 style="margin-top:0">This <span id="monthLabel">month</span>, broken down</h2>
      <dl class="kv">
        <dt>Chat (the AI thinking)</dt><dd id="m_llm">$0.00</dd>
        <dt>Voice / read-aloud</dt><dd id="m_tts">Included</dd>
        <dt>Image generation</dt><dd id="m_flux">$0.00</dd>
        <dt>Web searches <span class="muted">(the platform's own count of search tool calls; Tavily reports no spend)</span></dt><dd id="m_tav">$0.00</dd>
        <dt>Phone calls</dt><dd id="m_phone">$0.00</dd>
        <dt>Video &amp; design lab</dt><dd id="m_other">$0.00</dd>
        <dt><strong>Total this month</strong></dt><dd id="m_total"><strong>$0.00</strong></dd>
        <dt>What you actually cost the server this month</dt><dd id="m_cost" aria-live="polite">&hellip;</dd>
      </dl>
    </div>

    <p><a class="back" href="/my-creations" aria-label="See your generated videos and images on the My Creations page">See everything you've made &rarr; My Creations</a></p>

    <div class="card">
      <h2 style="margin-top:0">For the curious</h2>
      <dl class="kv">
        <dt>All-time total you've used</dt><dd id="a_total">$0.00</dd>
      </dl>
      <p class="muted" id="qty" style="margin-top:.6rem;font-size:.9rem"></p>
    </div>
  </main>

  <footer class="muted">Numbers refresh every time you open this page. Thanks for being here. &mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>

  <script>
    (async function(){
      const status = document.getElementById('status');
      let token = null; try { token = await getToken(); } catch(e) {}
      if(!token){
        status.className = 'status err';
        status.textContent = 'Please sign in at the chat site first, then reload this page.';
        return;
      }
      let r; try { r = await apiGet('/api/kade/my-usage', token); } catch(e) { status.className='status err'; status.textContent='Could not reach the server. Check your connection and reload.'; return; }
      if(!r.ok){
        status.className = 'status err';
        status.textContent = 'Could not load your usage right now. Try reloading in a moment.';
        return;
      }
      const d = await r.json();
      document.getElementById('monthLabel').textContent = d.monthLabel || 'month';
      document.getElementById('suggested').textContent = money(d.balanceUSD);
      document.getElementById('suggested').setAttribute('aria-label', 'Balance remaining ' + money(d.balanceUSD));
      const dn = document.getElementById('donate');
      dn.href = d.paypal;
      dn.setAttribute('aria-label', 'Top up via PayPal, opens in a new tab');
      const m = d.monthToDate || {};
      document.getElementById('m_llm').textContent = money(m.llmUSD);
      /* Voice is included with Kade's plan (July 21 2026). Show real minutes
         instead of a confusing $0.00; if an older charge from earlier in the
         month exists, show it honestly alongside. */
      var ttsLabel = 'Included' + (m.tts_chars > 0 ? ' \u00b7 ~' + listenTime(m.tts_chars) : '');
      if (m.ttsUSD > 0) { ttsLabel += ' (' + money(m.ttsUSD) + ' charged earlier this month, before voice went free)'; }
      document.getElementById('m_tts').textContent = ttsLabel;
      document.getElementById('m_flux').textContent = money(m.fluxUSD);
      document.getElementById('m_tav').textContent = money(m.tavilyUSD);
      document.getElementById('m_phone').textContent = money(m.phoneUSD);
      document.getElementById('m_other').textContent = money(m.otherUSD);
      document.getElementById('m_total').innerHTML = '<strong>'+money(m.totalUSD)+'</strong>';
      /* KADE Part 131: her ask -- "you have cost the server this much since the
       * first of the month." Charged / multiplier + extras, from /my-cost. */
      /* KADE Part 291: priceFactor is this person's own factor; the administrator's is 1 (she pays
       * the providers and is never charged), so the multiplier note is only for people it applies to. */
      try { var cr = await apiGet('/api/kade/my-cost', token); if (cr.ok) { var cj = await cr.json(); /* Oct 20 2026: a Family pack member (and the administrator) has priceFactor 1, so the contribution sentence does not apply. */ if (cj.priceFactor === 1) { var cn = document.getElementById('contribNote'); if (cn) cn.textContent = 'Your model usage and metered extras such as pictures, videos, songs, picture and library descriptions, and phone calls draw from your balance at the real provider cost, with no added contribution.'; } document.getElementById('m_cost').textContent = money(cj.totalUSD) + (cj.multiplier && cj.multiplier !== 1 && cj.priceFactor !== 1 ? ' (balances are charged ' + cj.multiplier + '\u00d7 real cost to help cover the rest of the platform)' : ''); } else { document.getElementById('m_cost').textContent = '\u2014'; } } catch(e) { document.getElementById('m_cost').textContent = '\u2014'; }
      document.getElementById('a_total').textContent = money((d.allTime||{}).totalUSD);
      const a = d.allTime || {};
      document.getElementById('qty').textContent =
        'All time, you have used about ' + num(a.tts_chars) + ' characters of voice (roughly ' + listenTime(a.tts_chars) + ' of listening \u2014 included free with Kade\u2019s voice plan), ' +
        num(a.flux_images) + ' generated images, ' + num(a.tavily_searches) + ' web searches, and ' +
        num(a.phone_minutes) + ' minutes of phone calls.';
      status.hidden = true;
      document.getElementById('content').hidden = false;
    })();
  </script>
</body></html>`;

const dashboardHtml = `<!doctype html><html lang="en"><head><title>Kade-AI Usage Dashboard</title>${SHARED_HEAD}<script src="/assets/library/access.js?v=20260928"></script>
<style>#familyAccess li { margin: 1rem 0; } #familyAccess .t { display: block; margin-bottom: .5rem; } #familyAccess button { font: inherit; min-height: 44px; padding: .5rem .8rem; } #familyAccess button:focus-visible { outline: 3px solid #5b1042; outline-offset: 3px; }</style></head>
<body>
  <p><a class="back" href="/c/new" aria-label="Back to chat">&larr; Back to chat</a></p>
  <h1>Kade-AI Usage Dashboard</h1>
  <p class="muted">Admin view. Spend, usage, and balances across everyone on the instance.</p>
  <p><a class="back" href="/logs" style="font-weight:600">&#128220; Logs &mdash; look up any user's conversations &rarr;</a></p>

  <div id="status" class="status" role="status" aria-live="polite">Loading…</div>

  <main id="content" hidden>
    <section class="card" id="familyAccess" aria-labelledby="h-family-access" hidden></section>
    <div class="card" id="books_card">
      <h2 style="margin-top:0">This month &mdash; the books <span class="muted" id="books_since"></span></h2>
      <p id="books_line" aria-live="polite">Loading the books&hellip;</p>
      <dl class="kv" id="books_users"></dl>
      <p class="muted" style="font-size:.85rem">"Cost the server" = the real provider price of each meter row, plus phone, image and video at real prices. A voice call is counted once, in the meter rows of the seat it ran on (yours for most calls); the voice call estimate a caller was charged is in their "charged" figure, not in "cost the server". The bridge closes the books on the 1st and pushes Kade one line.</p>
    </div>
    <!-- KADE Sep 25 2026 (Part 291): the funding ledger. Her words: "the difference between the
         record of them paying me back and what it cost me to actually fund them." -->
    <div class="card" id="fund_card" aria-labelledby="fund_head">
      <h2 id="fund_head" style="margin-top:0">Funding &mdash; what each person really cost you, and what they paid back</h2>
      <p class="muted" style="font-size:.9rem;margin:.2rem 0 .6rem">Really cost = the provider fees their use ran up: chat at the real model price, plus pictures, video, phone and the rest at their real price. Paid back = only what you record here. Credit you add with a +$5 button is kept as a grant and never counts as paid back. Fixed monthly bills are not split per person.</p>
      <p id="fund_line" role="status" aria-live="polite">Loading the funding figures&hellip;</p>
      <dl class="kv" id="fund_people"></dl>
      <h3 style="font-size:1.05rem;margin:1rem 0 .4rem">Record a repayment</h3>
      <div style="display:grid;gap:.7rem;max-width:26rem">
        <div>
          <label for="rp_user" style="display:block;font-weight:600;margin-bottom:.2rem">Who paid you back</label>
          <select id="rp_user" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit"></select>
        </div>
        <div>
          <label for="rp_usd" style="display:block;font-weight:600;margin-bottom:.2rem">Amount in dollars</label>
          <input id="rp_usd" type="text" inputmode="decimal" autocomplete="off" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <div>
          <label for="rp_at" style="display:block;font-weight:600;margin-bottom:.2rem">Day they paid</label>
          <input id="rp_at" type="date" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <div>
          <label for="rp_note" style="display:block;font-weight:600;margin-bottom:.2rem">Note (optional)</label>
          <input id="rp_note" type="text" maxlength="280" autocomplete="off" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <button type="button" id="rp_btn" style="font:inherit;font-weight:600;padding:.7rem 1rem;border-radius:10px;border:1px solid #1f7a49;background:#1f7a49;color:#fff;cursor:pointer">Record repayment</button>
        <p id="rp_status" role="status" aria-live="polite" tabindex="-1" class="muted" style="margin:.2rem 0 0"></p>
      </div>
      <h3 style="font-size:1.05rem;margin:1rem 0 .4rem">Repayments on record</h3>
      <ul id="rp_list" style="padding-left:1.2rem"></ul>
      <p class="muted" id="rp_empty" hidden>No repayments recorded yet.</p>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Totals <span class="muted" id="winlabel"></span></h2>
      <dl class="kv">
        <dt>LLM (chat): real cost to you, all time</dt><dd id="t_llm">$0.00</dd>
        <dt>LLM (chat): charged to other people's balances, all time</dt><dd id="t_llm_charged">$0.00</dd>
        <dt>Extra services (phone minutes, speech, pictures, video, search), all time</dt><dd id="t_extra">$0.00</dd>
        <dt>Extra services: charged to other people's balances, all time</dt><dd id="t_extra_charged">$0.00</dd>
        <dt>Voice call estimates, all time (the same calls are in the chat cost above, so they are not added again)</dt><dd id="t_voice_est">$0.00</dd>
        <dt><strong>Grand total real cost, all time</strong></dt><dd id="t_grand"><strong>$0.00</strong></dd>
        <dt>Total remaining balance (all users)</dt><dd id="t_bal">$0.00</dd>
      </dl>
    </div>

    <div class="card" id="twilio_card" hidden>
      <h2 style="margin-top:0">Twilio &mdash; SMS &amp; voice <span class="muted">(account-wide, not per-user)</span></h2>
      <dl class="kv">
        <dt>Spent all time</dt><dd id="tw_all">&mdash;</dd>
        <dt>Spent this month</dt><dd id="tw_month">&mdash;</dd>
        <dt>Balance remaining</dt><dd id="tw_bal">&mdash;</dd>
      </dl>
      <p class="muted" style="font-size:.85rem;margin-top:.5rem">Phone numbers, calls, and texts. Separate from the LibreChat spend above (that's per-user; this is one shared account bill).</p>
    </div>

    <div class="card" id="inworld_card" hidden>
      <h2 style="margin-top:0">Speech credit &mdash; Inworld <span class="muted">(your plan&rsquo;s monthly credit)</span></h2>
      <dl class="kv">
        <dt>Used this month, site + apps</dt><dd id="iw_used">&mdash;</dd>
        <dt>Monthly speech credit</dt><dd id="iw_incl">&mdash;</dd>
        <dt>Left before overage</dt><dd id="iw_left">&mdash;</dd>
        <dt>Past the credit</dt><dd id="iw_over">&mdash;</dd>
      </dl>
      <p class="muted" style="font-size:.85rem;margin-top:.5rem">This is the monthly speech credit of your Inworld plan, and it renews each month. Spoken replies stay free to the family; they come out of this credit. Speech past the credit is billed at the overage rate above. Phone-call speech is not counted here yet, and Fish voices are counted in with Inworld, so the Inworld console has the true account-wide number.</p>
    </div>

    <div class="card">
      <h2 style="margin-top:0">Add or link a caller</h2>
      <p class="muted" style="margin:.2rem 0 .8rem">The skeleton key. Give a phone number plus whatever you know — name, the email they use on the site — and their calls start landing on their own account and wallet. Works for brand-new folks and for fixing up existing ones (fields you leave blank stay as they were).</p>
      <div style="display:grid;gap:.7rem;max-width:26rem">
        <div>
          <label for="ac_name" style="display:block;font-weight:600;margin-bottom:.2rem">Name</label>
          <input id="ac_name" type="text" autocomplete="off" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <div>
          <label for="ac_phone" style="display:block;font-weight:600;margin-bottom:.2rem">Phone number</label>
          <input id="ac_phone" type="tel" inputmode="tel" autocomplete="off" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <div>
          <label for="ac_email" style="display:block;font-weight:600;margin-bottom:.2rem">Email on their site account</label>
          <input id="ac_email" type="email" autocomplete="off" style="width:100%;padding:.6rem;border:1px solid #b9c0cb;border-radius:8px;font:inherit">
        </div>
        <button type="button" id="ac_btn" class="addcred" style="font:inherit;font-weight:600;padding:.7rem 1rem;border-radius:10px;border:1px solid #1f7a49;background:#1f7a49;color:#fff;cursor:pointer">Wire them up</button>
        <p id="ac_status" role="status" aria-live="polite" class="muted" style="margin:.2rem 0 0"></p>
      </div>
    </div>

    <h2>By service</h2>
    <!-- KADE July 21 2026: was a 3-column table. Kade (screen-reader user):
         tables mean silently tracking which column you're in. Every value now
         sits DIRECTLY after its own label in a definition list. -->
    <div class="card">
      <dl class="kv" id="svc_list"></dl>
      <p class="muted" id="svc_empty" hidden>No voice / image / search usage logged yet.</p>
    </div>

    <h2>By person</h2>
    <!-- Same reason: was an 8-column table -- the worst offender. One card
         per person, every number labeled where it sits, +$5 button at the
         end of each card. -->
    <div id="user_cards"></div>
  </main>

  <footer class="muted">Refreshes on every load. &mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>

  <script>
    function svcQty(u, name){ const s=(u.services||{})[name]; return s? s.quantity.allTime : 0; }
    function svcExtra(u){ let t=0; for(const k in (u.services||{})){ t += u.services[k].costUSD.allTime; } return t; }
    function svcCharged(u){ let t=0; for(const k in (u.services||{})){ const s=u.services[k]; t += (s.chargedUSD || s.costUSD).allTime; } return t; }
    (async function(){
      const status = document.getElementById('status');
      let token = null; try { token = await getToken(); } catch(e) {}
      if(!token){ status.className='status err'; status.textContent='Please sign in at the chat site first, then reload this page.'; return; }
      let r; try { r = await apiGet('/api/kade/usage?days=30', token); } catch(e) { status.className='status err'; status.textContent='Could not reach the server. Check your connection and reload.'; return; }
      if(r.status===401 || r.status===403){ status.className='status err'; status.textContent='This dashboard is for admins only.'; return; }
      if(!r.ok){ status.className='status err'; status.textContent='Could not load the dashboard right now. Try reloading.'; return; }
      const d = await r.json();
      if (window.setupLibraryAccess) window.setupLibraryAccess(async function(path, options) {
        const body = options && options.json;
        const send = () => fetch('/api/kade/reading-room' + path, {
          method: body ? 'POST' : 'GET', credentials: 'include',
          headers: { Authorization: 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
          ...(body ? { body: JSON.stringify(body) } : {})
        });
        let response = await send();
        if (response.status === 401) { token = await getToken(); response = await send(); }
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Could not update the Family feature pack.');
        return data;
      });
      const t = d.totals || {};
      document.getElementById('winlabel').textContent = '(window = last ' + d.windowDays + ' days)';
      /* KADE Part 291: real provider cost first; what balances were charged stays beside it. */
      document.getElementById('t_llm').textContent = money(t.llmRealUSD ? t.llmRealUSD.allTime : t.llmSpendUSD.allTime);
      /* Part 291 review (F36, F14): charged = other people's balances only; voice estimates are
       * shown on their own line and left out of the grand total (their turns are in the chat cost). */
      document.getElementById('t_llm_charged').textContent = money((t.llmChargedUSD || t.llmSpendUSD).allTime);
      document.getElementById('t_extra').textContent = money((t.extraRealUSD || t.extraSpendUSD).allTime);
      /* Part 295: extras are charged at the platform factor too; the line above stays the real cost. */
      document.getElementById('t_extra_charged').textContent = money((t.extraChargedUSD || t.extraSpendUSD).allTime);
      document.getElementById('t_voice_est').textContent = money(t.voiceEstimateUSD ? t.voiceEstimateUSD.allTime : 0);
      document.getElementById('t_grand').innerHTML = '<strong>'+money((t.grandRealUSD || t.grandSpendUSD).allTime)+'</strong>';
      document.getElementById('t_bal').textContent = money(t.balanceUSD);

      /* KADE Part 131: the books card. */
      try {
        var br = await apiGet('/api/kade/books', token);
        if (br.ok) {
          var bj = await br.json();
          var since = bj.monthStart ? new Date(bj.monthStart).toLocaleDateString('en-US',{month:'long',day:'numeric'}) : '';
          document.getElementById('books_since').textContent = since ? '(since ' + since + ')' : '';
          document.getElementById('books_line').textContent = (bj.books && bj.books.now && bj.books.now.spoken) ? bj.books.now.spoken : ('Multiplier in force: ' + bj.multiplier + '. The bridge did not answer for the provider side.');
          var bu = document.getElementById('books_users'); bu.innerHTML = '';
          (bj.users || []).forEach(function(u){ var dt=document.createElement('dt'); dt.textContent = u.name + (u.role==='ADMIN'?' (admin)':''); var dd=document.createElement('dd'); dd.textContent = 'cost the server ' + money(u.totalUSD) + ' \u2014 ' + (u.role==='ADMIN' ? 'paid by you' : 'charged ' + money(u.chargedModelUSD + (u.chargedExtrasUSD != null ? u.chargedExtrasUSD : u.extrasUSD)) + (u.voiceEstimateUSD >= 0.01 ? ', including a voice call estimate of ' + money(u.chargedVoiceEstimateUSD != null ? u.chargedVoiceEstimateUSD : u.voiceEstimateUSD) : '')) + ', ' + num(u.turns) + ' meter rows'; bu.appendChild(dt); bu.appendChild(dd); });
          if (bj.totalUSD != null) { var dt2=document.createElement('dt'); dt2.innerHTML='<strong>Everyone</strong>'; var dd2=document.createElement('dd'); dd2.innerHTML='<strong>cost the server '+money(bj.totalUSD)+'</strong>'; bu.appendChild(dt2); bu.appendChild(dd2); }
        } else { document.getElementById('books_line').textContent = 'The books did not load.'; }
      } catch(e) { document.getElementById('books_line').textContent = 'The books did not load.'; }

      /* KADE Part 291: the Funding card. Everything a person typed is set with textContent, never
       * as HTML. The Record button is never disabled: a second press while saving says so, and each
       * submit carries one clientKey so a double tap records once. */
      function fundKey(){ try { if (window.crypto && crypto.randomUUID) { return crypto.randomUUID(); } } catch(e) {} return 'k' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10); }
      function fundDay(iso){ return iso ? new Date(iso).toLocaleDateString('en-US', {timeZone:'America/Chicago', month:'long', day:'numeric', year:'numeric'}) : ''; }
      function fundWord(p){ if (p.differenceUSD > 0) { return 'you have covered ' + money(p.differenceUSD) + ' more than they paid back'; } if (p.differenceUSD < 0) { return 'they are ' + money(-p.differenceUSD) + ' ahead'; } return 'even'; }
      var rpKey = fundKey();
      var rpBusy = false;
      async function loadRepayments(){
        var ul = document.getElementById('rp_list');
        var empty = document.getElementById('rp_empty');
        try {
          var lr = await apiGet('/api/kade/funding/ledger', token);
          if (!lr.ok) { ul.textContent = ''; empty.hidden = false; empty.textContent = 'The repayments did not load.'; return; }
          var lj = await lr.json();
          var list = lj.entries || [];
          ul.textContent = '';
          empty.textContent = 'No repayments recorded yet.';
          empty.hidden = list.length > 0;
          list.forEach(function(e){
            var li = document.createElement('li');
            var day = fundDay(e.at);
            var what = money(e.usd) + ' from ' + (e.name || 'someone') + (day ? ' on ' + day : '');
            var span = document.createElement('span');
            span.textContent = what + (e.note ? ' (' + e.note + ')' : '') + (e.voidedAt ? '. Removed.' : '');
            li.appendChild(span);
            li.appendChild(document.createTextNode(' '));
            var b = document.createElement('button');
            b.type = 'button';
            b.textContent = e.voidedAt ? 'Put it back' : 'Remove';
            b.setAttribute('aria-label', (e.voidedAt ? 'Put back ' : 'Remove ') + what);
            b.style.cssText = 'font:inherit;padding:.25rem .6rem;border-radius:8px;border:1px solid #1d55d0;background:transparent;color:inherit;cursor:pointer';
            b.dataset.id = String(e.id);
            b.addEventListener('click', async function(){
              var st = document.getElementById('rp_status');
              if (!e.voidedAt && !window.confirm('Remove ' + what + '? It stays on record and can be put back.')) { return; }
              var id = String(e.id);
              var said;
              st.textContent = e.voidedAt ? 'Putting it back…' : 'Removing…';
              try {
                var vr = await apiPost('/api/kade/funding/repayments/' + encodeURIComponent(e.id) + (e.voidedAt ? '/restore' : '/void'), token, {});
                var vj = await vr.json().catch(function(){ return {}; });
                said = vr.ok ? ((e.voidedAt ? 'Put back. ' : 'Removed. ') + (vj.spoken || '')) : (vj.error || 'That did not save. Try again.');
              } catch(err) { said = 'That did not save. Try again.'; }
              /* Review F29: the rebuild below destroys the button she pressed, which would drop her
               * focus to the top of the page. Put it on the rebuilt button for the same entry (it now
               * reads the other way round), or on the status line if that entry did not come back,
               * then say the result in the status region. */
              await loadFunding();
              var again = null;
              var rebuilt = document.getElementById('rp_list').querySelectorAll('button');
              for (var i = 0; i < rebuilt.length; i++) { if (rebuilt[i].dataset.id === id) { again = rebuilt[i]; break; } }
              if (again) { again.focus(); } else { st.focus(); }
              st.textContent = said;
            });
            li.appendChild(b);
            ul.appendChild(li);
          });
        } catch(e) { ul.textContent = ''; empty.hidden = false; empty.textContent = 'The repayments did not load.'; }
      }
      async function loadFunding(){
        var line = document.getElementById('fund_line');
        var dl = document.getElementById('fund_people');
        try {
          var pr = await apiGet('/api/kade/funding/people', token);
          if (!pr.ok) { line.textContent = 'The funding figures did not load.'; }
          else {
            var pj = await pr.json();
            line.textContent = pj.spoken || '';
            dl.textContent = '';
            (pj.people || []).filter(function(p){ return !p.admin; }).forEach(function(p){
              var dt = document.createElement('dt');
              dt.textContent = p.name || 'Someone';
              var dd = document.createElement('dd');
              var parts = (p.breakdown || []).filter(function(f){ return f.realUSD >= 0.01; }).slice(0, 3).map(function(f){ return f.label + ' ' + money(f.realUSD); });
              dd.textContent = 'really cost ' + money(p.realCostUSD) + (parts.length ? ' (' + parts.join(', ') + ')' : '') + ' · paid back ' + money(p.paidBackUSD) + ' · ' + fundWord(p);
              dl.appendChild(dt);
              dl.appendChild(dd);
            });
          }
        } catch(e) { line.textContent = 'The funding figures did not load.'; }
        await loadRepayments();
      }
      (function(){
        var sel = document.getElementById('rp_user');
        var first = document.createElement('option');
        first.value = '';
        first.textContent = 'Choose a person';
        sel.appendChild(first);
        (d.perUser || []).filter(function(u){ return u.role !== 'ADMIN' && u.userId; }).slice().sort(function(a, b){ return String(a.name || '').localeCompare(String(b.name || '')); }).forEach(function(u){
          var o = document.createElement('option');
          o.value = u.userId;
          o.textContent = u.name || u.email || u.userId;
          sel.appendChild(o);
        });
        var today = new Date().toLocaleDateString('en-CA', {timeZone:'America/Chicago'});
        var at = document.getElementById('rp_at');
        at.value = today;
        at.max = today;
        document.getElementById('rp_btn').addEventListener('click', async function(){
          var st = document.getElementById('rp_status');
          if (rpBusy) { st.textContent = 'Still saving the last one.'; return; }
          var userId = sel.value;
          var amount = document.getElementById('rp_usd').value.trim();
          if (!userId) { st.textContent = 'Choose who paid you back.'; sel.focus(); return; }
          if (!amount) { st.textContent = 'Type the amount they paid, like 30.'; document.getElementById('rp_usd').focus(); return; }
          rpBusy = true;
          st.textContent = 'Saving…';
          try {
            var resp = await apiPost('/api/kade/funding/repayments', token, { userId: userId, usd: amount, at: at.value, note: document.getElementById('rp_note').value.trim(), clientKey: rpKey });
            var j = await resp.json().catch(function(){ return {}; });
            if (resp.ok && j.ok) {
              st.textContent = j.duplicate ? 'That one was already recorded.' : (j.spoken || 'Recorded.');
              rpKey = fundKey();
              document.getElementById('rp_usd').value = '';
              document.getElementById('rp_note').value = '';
              loadFunding();
            } else {
              st.textContent = (j && j.error) || 'That did not save. Try again.';
            }
          } catch(e) { st.textContent = 'That did not save. Try again.'; }
          rpBusy = false;
        });
      })();
      loadFunding();

      const tw = d.twilio;
      if (tw) {
        document.getElementById('tw_all').textContent = (tw.allTimeUSD==null?'\u2014':money(tw.allTimeUSD));
        document.getElementById('tw_month').textContent = (tw.monthToDateUSD==null?'\u2014':money(tw.monthToDateUSD));
        document.getElementById('tw_bal').textContent = (tw.balanceUSD==null?'\u2014':money(tw.balanceUSD));
        document.getElementById('twilio_card').hidden = false;
      }

      const acBtn = document.getElementById('ac_btn');
      acBtn.addEventListener('click', async function(){
        const st = document.getElementById('ac_status');
        const phone = document.getElementById('ac_phone').value.trim();
        const name = document.getElementById('ac_name').value.trim();
        const email = document.getElementById('ac_email').value.trim();
        if(phone.replace(/\D/g,'').length < 10){ st.textContent = 'Need a full 10-digit phone number.'; return; }
        acBtn.disabled = true; st.textContent = 'Wiring\u2026';
        try {
          const resp = await apiPost('/api/kade/admin/phone-register', token, { phone: phone, name: name, email: email });
          const j = await resp.json();
          if(resp.ok && j.ok){
            let line = 'Wired ' + (name || 'caller') + ' at ' + (j.phone || phone) + '.';
            if(email && j.accountMatch){
              line += j.accountMatch.found
                ? ' Email matched the site account for ' + j.accountMatch.name + ' \u2014 calls will attribute and bill to them.'
                : ' Heads up: no site account uses that email yet \u2014 the row is saved, but nothing attributes until that account exists.';
            }
            st.textContent = line;
            document.getElementById('ac_name').value = '';
            document.getElementById('ac_phone').value = '';
            document.getElementById('ac_email').value = '';
          } else {
            st.textContent = (j && j.error) || 'That did not save \u2014 try again.';
          }
        } catch(e){ st.textContent = 'That did not save \u2014 try again.'; }
        acBtn.disabled = false;
      });

      const iw = d.inworld;
      if (iw && iw.includedChars) {
        var iwUsed = iw.monthChars || 0;
        var iwPct = Math.round(iwUsed * 100 / iw.includedChars);
        document.getElementById('iw_used').textContent = num(iwUsed) + ' characters \u2014 about ' + listenTime(iwUsed) + ' of speech, ' + iwPct + '% of the credit';
        document.getElementById('iw_incl').textContent = num(iw.includedChars) + ' characters a month';
        document.getElementById('iw_left').textContent = num(Math.max(0, iw.includedChars - iwUsed)) + ' characters';
        /* Part 291: the overage rate comes from the server (KADE_INWORLD_USD_PER_M). */
        var iwRate = money(iw.overagePerMillionUSD || 10) + ' per million characters';
        document.getElementById('iw_over').textContent = (iw.overageChars > 0)
          ? num(iw.overageChars) + ' characters over, about ' + money(iw.overageUSD || 0) + ' at ' + iwRate
          : 'Nothing over yet. Overage is ' + iwRate + '.';
        document.getElementById('inworld_card').hidden = false;
      }

      const svcList = document.getElementById('svc_list');
      const svcNames = Object.keys(d.perService||{});
      if(svcNames.length===0){
        document.getElementById('svc_empty').hidden = false;
      } else {
        svcList.innerHTML = svcNames.map(function(name){
          const s = d.perService[name];
          return '<dt>'+name+'</dt><dd>'+num(s.quantity.allTime)+' '+(s.unit||'')+' \u00b7 '+money(s.costUSD.allTime)+'</dd>';
        }).join('');
      }

      const ub = document.getElementById('user_cards');
      ub.innerHTML = (d.perUser||[]).map(function(u){
        const uid = String(u.userId||'').replace(/[^a-zA-Z0-9]/g,'');
        const safeName = (u.name||'this user').replace(/["&<>]/g,'');
        return '<section class="card">'+
          '<h3 style="margin:.1rem 0 .5rem;font-size:1.05rem">'+safeName+(u.role==='ADMIN'?' <span class="muted">(admin)</span>':'')+'</h3>'+
          '<dl class="kv">'+
          '<dt>Chat (LLM): real cost to you, all time</dt><dd>'+money((u.llmRealUSD || u.llmSpendUSD).allTime)+(u.role==='ADMIN' ? '' : ' (charged to their balance '+money(u.llmSpendUSD.allTime)+')')+'</dd>'+
          '<dt>Voice, all time</dt><dd>'+num(svcQty(u,'tts'))+' chars \u00b7 ~'+listenTime(svcQty(u,'tts'))+'</dd>'+
          '<dt>Images</dt><dd>'+num(svcQty(u,'flux'))+'</dd>'+
          '<dt>Searches <span class="muted">(platform tally of tool calls)</span></dt><dd>'+num(svcQty(u,'tavily'))+'</dd>'+
          '<dt>Extra services: real cost to you, all time</dt><dd>'+money(svcExtra(u))+(u.role==='ADMIN' ? '' : ' (charged to their balance '+money(svcCharged(u))+')')+'</dd>'+
          '<dt>Balance</dt><dd id="bal_'+uid+'">'+money(u.balanceUSD)+'</dd>'+
          '</dl>'+
          '<button type="button" class="addcred" data-uid="'+(u.userId||'')+'" data-balid="bal_'+uid+'" aria-label="Add five dollars of credit to '+safeName+'">+$5 credit</button>'+
          '</section>';
      }).join('');

      ub.addEventListener('click', async function(ev){
        const btn = ev.target.closest('button.addcred'); if(!btn){ return; }
        const uid = btn.getAttribute('data-uid'); if(!uid){ return; }
        const orig = btn.textContent; btn.disabled = true; btn.textContent = '...';
        try {
          const resp = await apiPost('/api/kade/add-credits', token, { userId: uid, amountUSD: 5 });
          if(resp.ok){
            const j = await resp.json();
            const balCell = document.getElementById(btn.getAttribute('data-balid') || '');
            if(balCell){ balCell.textContent = money(j.balanceUSD); }
            btn.textContent = 'Added';
            status.hidden = false; status.className = 'status'; status.textContent = 'Added $5 -- new balance ' + money(j.balanceUSD) + '.';
          } else { btn.textContent = 'Failed'; }
        } catch(e){ btn.textContent = 'Failed'; }
        setTimeout(function(){ btn.textContent = orig; btn.disabled = false; }, 1600);
      });

      status.hidden = true;
      document.getElementById('content').hidden = false;
    })();
  </script>
</body></html>`;

const creationsHtml = `<!doctype html><html lang="en"><head><title>My Creations</title>${SHARED_HEAD}
<style>
  .asset video, .asset img { width: 100%; max-width: 640px; border-radius: 10px; display: block; }
  .asset audio { width: 100%; max-width: 640px; display: block; margin-bottom:.3rem; }
  .asset .meta { font-size: .9rem; margin-top: .5rem; }
  .asset .prompt, .asset .desc { margin-top: .35rem; font-size: .95rem; }
  .pill { display:inline-block; font-size:.8rem; font-weight:600; padding:.1rem .55rem; border-radius:999px; background:#e8f0fe; color:#1d4ed8; margin-right:.4rem; }
  button.share, button.dl { margin-top:.6rem; margin-right:.5rem; font: inherit; font-weight:600; padding:.5rem .9rem; border-radius:10px; border:1px solid #1d55d0; background:#fff; color:#1d55d0; cursor:pointer; }
  button.dl { border-color:#1f7a49; color:#1f7a49; }
  button.dl:focus-visible { outline:3px solid #ffbf47; outline-offset:2px; }
  button.share[aria-pressed="true"] { background:#1d55d0; color:#fff; }
  button.share:focus-visible { outline:3px solid #ffbf47; outline-offset:2px; }
  @media (prefers-color-scheme: dark) {
    .pill { background:#1e3a8a; color:#dbeafe; }
    button.share, button.dl { background:#1e2127; }
    button.share[aria-pressed="true"] { background:#1d55d0; color:#fff; }
  }
</style>
</head>
<body>
  <p><a class="back" href="/c/new" aria-label="Back to chat">&larr; Back to chat</a> &nbsp;&middot;&nbsp; <a class="back" href="/wall-of-fame">Wall of Fame &rarr;</a></p>
  <h1>My Creations</h1>
  <p class="muted">Every video, image, and audio clip you've generated here, newest first. Videos and audio play right on this page. Hit "Share to the Wall of Fame" on a favorite and everyone on the site can enjoy it too.</p>

  <p><label for="creationSearch">Search creations</label> <input id="creationSearch" type="search"></p>
  <p><label for="creationKind">Kind</label> <select id="creationKind"><option value="all">All kinds</option><option value="audio">Audio</option><option value="image">Pictures</option><option value="video">Videos</option><option value="document">Documents</option></select></p>
  <p><label><input type="checkbox" id="creationArchived"> Show archived creations</label></p>
  <p class="muted">Archive hides an item here and keeps its file and current sharing setting. Show archived creations to restore it.</p>
  <div id="status" class="status" role="status" aria-live="polite">Loading your creations…</div>

  <main id="content" hidden aria-label="Your generated videos, images, and audio"></main>

  <footer class="muted">Fresh every time you open this page. Videos are backed up to Kade's own storage automatically, so they won't vanish — but download anything you want a personal copy of. &mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>

  <script>
    (async function(){
      const status = document.getElementById('status');
      let token = null; try { token = await getToken(); } catch(e) {}
      if(!token){
        status.className = 'status err';
        status.textContent = 'Please sign in at the chat site first, then reload this page.';
        return;
      }
      const r = await apiGet('/api/kade/my-assets?includeArchived=1', token);
      if(!r.ok){
        status.className = 'status err';
        status.textContent = 'Could not load your creations right now. Try reloading in a moment.';
        return;
      }
      const d = await r.json();
      const main = document.getElementById('content');
      if(!d.assets || d.assets.length === 0){
        status.textContent = 'Nothing here yet! Anything you generate with the video or image agents from now on will show up on this page automatically.';
        return;
      }
      const vids = d.assets.filter(function(a){ return a.kind === 'video'; }).length;
      const auds = d.assets.filter(function(a){ return a.kind === 'audio'; }).length;
      const docs = d.assets.filter(function(a){ return a.kind === 'document'; }).length;
      const imgs = d.assets.length - vids - auds - docs;
      status.textContent = 'You have ' + d.assets.length + ' creation' + (d.assets.length===1?'':'s') + ': ' + vids + ' video' + (vids===1?'':'s') + ', ' + imgs + ' image' + (imgs===1?'':'s') + ', ' + auds + ' audio clip' + (auds===1?'':'s') + (docs ? ', and ' + docs + ' document' + (docs===1?'':'s') : '') + '.';
      function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function when(iso){
        try { return new Date(iso).toLocaleString('en-US', { month:'long', day:'numeric', year:'numeric', hour:'numeric', minute:'2-digit' }); }
        catch(e){ return ''; }
      }
      main.innerHTML = d.assets.map(function(a, i){
        const kindLabel = a.kind === 'video' ? 'Video' : a.kind === 'audio' ? 'Audio' : a.kind === 'document' ? 'Document' : 'Image';
        const title = kindLabel + ' — ' + when(a.createdAt);
        const desc = a.description || a.prompt || ('Generated ' + a.kind);
        let media;
        if(a.kind === 'video'){
          media = '<video controls preload="metadata" playsinline aria-label="' + esc(desc) + '"><source src="' + esc(a.url) + '">' +
                  (a.backupUrl ? '<source src="' + esc(a.backupUrl) + '">' : '') + '</video>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open or download this video in a new tab">Open or download this video</a>' +
                  (a.backupUrl ? ' &middot; <a href="' + esc(a.backupUrl) + '" target="_blank" rel="noreferrer" aria-label="Open the backup copy of this video">backup copy</a>' : '');
        } else if(a.kind === 'audio'){
          media = '<audio controls preload="metadata" aria-label="' + esc(desc) + '"><source src="' + esc(a.url) + '">' +
                  (a.backupUrl ? '<source src="' + esc(a.backupUrl) + '">' : '') + '</audio>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open or download this audio clip in a new tab">Open or download this audio</a>' +
                  (a.backupUrl ? ' &middot; <a href="' + esc(a.backupUrl) + '" target="_blank" rel="noreferrer" aria-label="Open the backup copy of this audio">backup copy</a>' : '');
        } else if(a.kind === 'document'){
          /* Part 91.7 (Fable review): kade_make_file lands documents here, and
           * the else-branch below would render an .xlsx URL inside an <img>
           * tag — a broken picture standing where a spreadsheet should be. A
           * document's face is its SPOKEN SUMMARY, written at generation
           * time; the Download button below already streams it with the right
           * type and filename. */
          media = '<p class="desc">' + esc(a.spoken || ('A ' + ((a.model || 'text').toUpperCase()) + ' file.')) + '</p>' +
                  '<p class="meta">File type: ' + esc((a.model || 'document').toUpperCase()) + '. Use the Download button below to save and open it.</p>';
        } else {
          media = '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open full-size image in a new tab"><img loading="lazy" src="' + esc(a.url) + '" alt="' + esc(desc) + '"></a>';
        }
        /* July 13 2026 VO audit: aria-label repeating the inner h2 = iOS
         * VoiceOver double-read (same class as the July 11 message bug).
         * The heading labels the section instead. */
        return '<section class="card asset" data-asset-id="' + esc(a.id) + '" aria-labelledby="asset-h-' + esc(a.id) + '">' +
          '<h2 id="asset-h-' + esc(a.id) + '" style="margin:0 0 .5rem;font-size:1.05rem">' + esc(title) + '</h2>' +
          media +
          '<p class="meta"><span class="pill">' + esc(a.kind) + '</span>' + esc(a.model || a.service) + (a.costUSD ? ' &middot; ' + money(a.costUSD) : '') + '</p>' +
          (a.description && a.kind !== 'document' ? '<p class="desc"><strong>' + (a.kind === 'audio' ? 'What you will hear:' : 'What it looks like:') + '</strong> ' + esc(a.description) + '</p>' : '') +
          (a.prompt ? '<p class="prompt"><strong>Prompt:</strong> ' + esc(a.prompt) + '</p>' : '') +
          '<button type="button" class="dl" data-id="' + esc(a.id) + '" data-kind="' + esc(a.kind) + '" aria-label="Download this ' + esc(a.kind) + ' to your device">Download</button>' +
          '<button type="button" class="archive" data-id="' + esc(a.id) + '">' + (a.archived ? 'Restore to library' : 'Archive') + '</button>' +
          '<button type="button" class="share" data-id="' + esc(a.id) + '" aria-pressed="' + (a.shared ? 'true' : 'false') + '">' +
            (a.shared ? 'On the Wall of Fame — tap to remove' : 'Share to the Wall of Fame') + '</button>' +
        '</section>';
      }).join('');
      function filterCreations(){
        const text=document.getElementById('creationSearch').value.toLocaleLowerCase();
        const kind=document.getElementById('creationKind').value;
        const archived=document.getElementById('creationArchived').checked;
        let shown=0;
        main.querySelectorAll('[data-asset-id]').forEach(function(row){
          const asset=d.assets.find(function(a){return a.id===row.getAttribute('data-asset-id');});
          row.hidden=(!archived && asset.archived) || (kind!=='all' && asset.kind!==kind) || !((asset.description||'')+' '+(asset.prompt||'')+' '+(asset.model||'')).toLocaleLowerCase().includes(text);
          if(!row.hidden)shown++;
        });
        status.textContent=shown+' creations shown.';
      }
      document.getElementById('creationSearch').oninput=filterCreations;
      document.getElementById('creationKind').onchange=filterCreations;
      document.getElementById('creationArchived').onchange=filterCreations;
      filterCreations();
      main.addEventListener('click', async function(ev){
        const archive=ev.target.closest('button.archive');
        if(archive){
          const asset=d.assets.find(function(a){return a.id===archive.getAttribute('data-id');});
          archive.disabled=true;
          try {
            const response=await apiPost('/api/kade/my-assets/'+encodeURIComponent(asset.id)+'/archive',token,{archived:!asset.archived});
            if(!response.ok)throw new Error('Could not update library');
            asset.archived=!asset.archived;archive.textContent=asset.archived?'Restore to library':'Archive';
            filterCreations(); document.getElementById('creationArchived').focus();
            status.textContent=asset.archived?'Archived. Show archived creations to restore it.':'Restored to library.';
          }catch(error){status.textContent='Could not update the library. Try again.';}
          archive.disabled=false;return;
        }

        const dlBtn = ev.target.closest('button.dl');
        if(dlBtn){
          downloadAsset(dlBtn.getAttribute('data-id'), dlBtn.getAttribute('data-kind'), dlBtn, status, token);
          return;
        }
        const btn = ev.target.closest('button.share');
        if(!btn){ return; }
        const nowShared = btn.getAttribute('aria-pressed') !== 'true';
        btn.disabled = true;
        try{
          const resp = await apiPost('/api/kade/my-assets/' + btn.getAttribute('data-id') + '/share', token, { shared: nowShared });
          if(resp.ok){
            btn.setAttribute('aria-pressed', nowShared ? 'true' : 'false');
            btn.textContent = nowShared ? 'On the Wall of Fame — tap to remove' : 'Share to the Wall of Fame';
            status.textContent = nowShared ? 'Shared to the Wall of Fame!' : 'Removed from the Wall of Fame.';
          } else {
            status.textContent = 'Could not update sharing just now — try again in a moment.';
          }
        }catch(e){
          status.textContent = 'Could not update sharing just now — try again in a moment.';
        }
        btn.disabled = false;
      });
      status.hidden = false;
      main.hidden = false;
    })();
  </script>
</body></html>`;

const wallHtml = `<!doctype html><html lang="en"><head><title>Wall of Fame</title>${SHARED_HEAD}
<style>
  .asset video, .asset img { width: 100%; max-width: 640px; border-radius: 10px; display: block; }
  .asset audio { width: 100%; max-width: 640px; display: block; margin-bottom:.3rem; }
  .asset .meta { font-size: .9rem; margin-top: .5rem; }
  .asset .prompt, .asset .desc { margin-top: .35rem; font-size: .95rem; }
  .pill { display:inline-block; font-size:.8rem; font-weight:600; padding:.1rem .55rem; border-radius:999px; background:#fdf1d7; color:#8a6100; margin-right:.4rem; }
  button.dl { margin-top:.6rem; font: inherit; font-weight:600; padding:.5rem .9rem; border-radius:10px; border:1px solid #1f7a49; background:#fff; color:#1f7a49; cursor:pointer; }
  button.dl:focus-visible { outline:3px solid #ffbf47; outline-offset:2px; }
  @media (prefers-color-scheme: dark) { .pill { background:#5c4300; color:#ffe9b3; } button.dl { background:#1e2127; } }
</style>
</head>
<body>
  <p><a class="back" href="/c/new" aria-label="Back to chat">&larr; Back to chat</a> &nbsp;&middot;&nbsp; <a class="back" href="/my-creations">My Creations</a></p>
  <h1>Wall of Fame</h1>
  <p class="muted">The best AI creations from everyone on Kade-AI — shared by their makers. Add your own from your <a href="/my-creations">My Creations</a> page.</p>

  <div id="status" class="status" role="status" aria-live="polite">Loading the wall…</div>

  <main id="content" hidden aria-label="Creations shared by everyone on the site"></main>

  <footer class="muted">Only things people chose to share appear here. &mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>

  <script>
    (async function(){
      const status = document.getElementById('status');
      let token = null; try { token = await getToken(); } catch(e) {}
      if(!token){
        status.className = 'status err';
        status.textContent = 'Please sign in at the chat site first, then reload this page.';
        return;
      }
      const r = await apiGet('/api/kade/wall', token);
      if(!r.ok){
        status.className = 'status err';
        status.textContent = 'Could not load the wall right now. Try reloading in a moment.';
        return;
      }
      const d = await r.json();
      const main = document.getElementById('content');
      if(!d.assets || d.assets.length === 0){
        status.textContent = 'The wall is empty so far. Be the first: open My Creations and share a favorite!';
        return;
      }
      status.textContent = d.assets.length + ' shared creation' + (d.assets.length===1?'':'s') + ' on the wall.';
      function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
      function when(iso){
        try { return new Date(iso).toLocaleString('en-US', { month:'long', day:'numeric', year:'numeric' }); }
        catch(e){ return ''; }
      }
      main.innerHTML = d.assets.map(function(a){
        const kindLabel = a.kind === 'video' ? 'Video' : a.kind === 'audio' ? 'Audio' : a.kind === 'document' ? 'Document' : 'Image';
        const title = kindLabel + ' by ' + (a.by || 'Someone') + ' — ' + when(a.createdAt);
        const desc = a.description || a.prompt || ('Shared ' + a.kind);
        let media;
        if(a.kind === 'video'){
          media = '<video controls preload="metadata" playsinline aria-label="' + esc(desc) + '"><source src="' + esc(a.url) + '">' +
                  (a.backupUrl ? '<source src="' + esc(a.backupUrl) + '">' : '') + '</video>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open or download this video in a new tab">Open or download this video</a>';
        } else if(a.kind === 'audio'){
          media = '<audio controls preload="metadata" aria-label="' + esc(desc) + '"><source src="' + esc(a.url) + '">' +
                  (a.backupUrl ? '<source src="' + esc(a.backupUrl) + '">' : '') + '</audio>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open or download this audio clip in a new tab">Open or download this audio</a>';
        } else if(a.kind === 'document'){
          /* Part 91.7 — a shared document's face is its spoken summary, not a
           * broken <img>. Same reasoning as the My Creations branch. */
          media = '<p class="desc">' + esc(a.spoken || a.description || 'A shared document.') + '</p>' +
                  '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open or download this document in a new tab">Open or download this document</a>';
        } else {
          media = '<a href="' + esc(a.url) + '" target="_blank" rel="noreferrer" aria-label="Open full-size image in a new tab"><img loading="lazy" src="' + esc(a.url) + '" alt="' + esc(desc) + '"></a>';
        }
        /* July 13 2026 VO audit: aria-label repeating the inner h2 = iOS
         * VoiceOver double-read (same class as the July 11 message bug).
         * The heading labels the section instead. */
        return '<section class="card asset" aria-labelledby="asset-h-' + esc(a.id) + '">' +
          '<h2 id="asset-h-' + esc(a.id) + '" style="margin:0 0 .5rem;font-size:1.05rem">' + esc(title) + '</h2>' +
          media +
          '<p class="meta"><span class="pill">' + esc(a.by || 'Someone') + '</span>' + esc(a.kind) + (a.model ? ' &middot; ' + esc(a.model) : '') + '</p>' +
          (a.description && a.kind !== 'document' ? '<p class="desc"><strong>' + (a.kind === 'audio' ? 'What you will hear:' : 'What it looks like:') + '</strong> ' + esc(a.description) + '</p>' : '') +
          (a.prompt ? '<p class="prompt"><strong>Prompt:</strong> ' + esc(a.prompt) + '</p>' : '') +
          '<button type="button" class="dl" data-id="' + esc(a.id) + '" data-kind="' + esc(a.kind) + '" aria-label="Download this ' + esc(a.kind) + ' by ' + esc(a.by || 'Someone') + '">Download</button>' +
        '</section>';
      }).join('');
      main.addEventListener('click', function(ev){
        const dlBtn = ev.target.closest('button.dl');
        if(dlBtn){ downloadAsset(dlBtn.getAttribute('data-id'), dlBtn.getAttribute('data-kind'), dlBtn, status, token); }
      });
      status.hidden = false;
      main.hidden = false;
    })();
  </script>
</body></html>`;

/* KADE July 3 2026: /game-room — the Game Parlor leaderboard. Family
 * standings computed live from finished tables. Screen-reader-first:
 * real tables with scoped headers, status region, prose summaries. */
const feedbackHtml = `<!doctype html><html lang="en"><head><title>Feedback & Bug Reports</title>${SHARED_HEAD}</head>
<body>
  <a class="back" href="/c/new">&larr; Back to chat</a>
  <h1>Feedback &amp; Bug Reports</h1>
  <p class="muted">Everything your users filed by telling any character. Newest first. Marking a report <strong>Solved</strong> notifies the reporter (push or their next chat, delivered by their character) — and they can reopen it by just saying so.</p>
  <div id="filters" hidden style="margin:.5rem 0">
    <button id="f-open" class="btn" type="button" aria-pressed="true">Open only</button>
    <button id="f-all" class="btn" type="button" aria-pressed="false" style="background:#555">Show all</button>
  </div>
  <div id="status" class="status" role="status">Loading your feedback&hellip;</div>
  <div id="list" aria-live="polite"></div>
  <footer class="muted">Free feature. Reports are attributed to the user who sent them.</footer>
<script>
  var TOKEN=null; var MODE='open';
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  function whenStr(d){ try{ return new Date(d).toLocaleString('en-US'); }catch(e){ return ''; } }
  function catLabel(c){ return c==='bug'?'Bug':c==='feature'?'Feature request':'Feedback'; }
  function stBtn(id,st,label){ return '<button class="btn" type="button" data-id="'+id+'" data-st="'+st+'" style="background:#555;font-size:.85rem;padding:.4rem .8rem;margin:.2rem .3rem 0 0">'+label+'</button>'; }
  function render(items){
    var list=document.getElementById('list'); list.innerHTML='';
    items.forEach(function(it){
      var who = it.user ? (it.user.name||it.user.email||'a user') : 'a user';
      var card=document.createElement('div'); card.className='card';
      card.innerHTML =
        '<h2>'+esc(it.subject||'(no subject)')+' <span class="muted">&mdash; '+catLabel(it.category)+'</span></h2>'+
        '<p>'+esc(it.detail)+'</p>'+
        '<dl class="kv" style="grid-template-columns:auto 1fr">'+
          '<dt>From</dt><dd style="text-align:left">'+esc(who)+'</dd>'+
          '<dt>Filed by</dt><dd style="text-align:left">'+esc(it.agent||'agent')+' ('+esc(it.surface||'chat')+')'+(it.platform?' on '+esc(it.platform)+(it.appVersion?' '+esc(it.appVersion):''):'')+(it.device?', '+esc(it.device):'')+'</dd>'+
          '<dt>When</dt><dd style="text-align:left">'+esc(whenStr(it.createdAt))+'</dd>'+
          '<dt>Status</dt><dd style="text-align:left" id="st-'+it._id+'"><strong>'+esc(it.status)+'</strong></dd>'+
        '</dl>'+
        '<div>'+stBtn(it._id,'acknowledged','Mark seen')+stBtn(it._id,'resolved','Resolved')+stBtn(it._id,'wontfix','Ignore')+'</div>';
      list.appendChild(card);
    });
    list.querySelectorAll('button[data-id]').forEach(function(b){
      b.addEventListener('click', function(){ setStatus(b.getAttribute('data-id'), b.getAttribute('data-st'), b); });
    });
  }
  async function load(){
    var statusEl=document.getElementById('status');
    if(!TOKEN){ TOKEN=await getToken(); }
    if(!TOKEN){ statusEl.className='status err'; statusEl.textContent='Please sign in on the main site first, then reload this page.'; return; }
    statusEl.className='status'; statusEl.textContent='Loading your feedback…';
    var r=await apiGet('/api/kade/feedback?status='+MODE, TOKEN);
    if(r.status===401||r.status===403){ statusEl.className='status err'; statusEl.textContent='This page is for admins only.'; return; }
    if(!r.ok){ statusEl.className='status err'; statusEl.textContent='Could not load feedback (error '+r.status+').'; return; }
    var items=await r.json();
    document.getElementById('filters').hidden=false;
    render(items);
    statusEl.className='status';
    statusEl.textContent = items.length ? (items.length+' report'+(items.length===1?'':'s')+' shown.') : ('No '+(MODE==='open'?'open ':'')+'reports yet.');
  }
  async function setStatus(id,st,b){
    b.disabled=true; var old=b.textContent; b.textContent='Saving…';
    var r=await apiPost('/api/kade/feedback/'+id+'/status', TOKEN, {status:st});
    if(r.ok){ var cell=document.getElementById('st-'+id); if(cell){ cell.innerHTML='<strong>'+st+'</strong>'; } b.textContent='Done'; if(MODE==='open'){ setTimeout(load,400); } }
    else { b.textContent=old; b.disabled=false; }
  }
  function setMode(m){
    MODE=m;
    var o=document.getElementById('f-open'), a=document.getElementById('f-all');
    o.setAttribute('aria-pressed', m==='open'?'true':'false'); o.style.background = m==='open'?'#1f7a49':'#555';
    a.setAttribute('aria-pressed', m==='all'?'true':'false'); a.style.background = m==='all'?'#1f7a49':'#555';
    load();
  }
  document.getElementById('f-open').addEventListener('click', function(){ setMode('open'); });
  document.getElementById('f-all').addEventListener('click', function(){ setMode('all'); });
  load();
</script>
</body></html>`;

const notificationsHtml = `<!doctype html><html lang="en"><head><title>Notifications & Reminders</title>${SHARED_HEAD}</head>
<body>
  <a class="back" href="/c/new">&larr; Back to chat</a>
  <h1>Notifications &amp; Reminders</h1>
  <p class="muted">Everything here is opt-in and off by default (except in-chat reminders, which are free and silent). Say "remind me to take my meds at 9" to any character and it becomes a real reminder. You pick how each kind of nudge reaches you.</p>
  <div id="status" class="status" role="status">Loading your settings&hellip;</div>

  <div class="card">
    <h2>Push notifications on this device</h2>
    <p>Real notifications on your phone or computer, even with the site closed. On iPhone this only works from the installed app &mdash; Share button, then "Add to Home Screen" &mdash; and iOS 16.4 or newer.</p>
    <p id="push-state" class="muted">Checking&hellip;</p>
    <button id="btn-push" class="btn" type="button">Turn on push for this device</button>
    <button id="btn-push-off" class="btn" type="button" style="background:#555" hidden>Turn push off everywhere</button>
  </div>

  <div class="card">
    <h2>How should each nudge reach you?</h2>
    <form id="prefs-form">
      <fieldset style="border:1px solid #8884;border-radius:8px;margin:.6rem 0;padding:.6rem">
        <legend><strong>Reminders</strong> (things you asked a character to remind you about)</legend>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="reminders" value="chat"> In chat &mdash; your next conversation opens with it (free, silent)</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="reminders" value="push"> Push notification to my devices (free)</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="reminders" value="call"> Phone call &mdash; a character calls and tells me out loud</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="reminders" value="off"> Off &mdash; never remind me</label>
      </fieldset>
      <fieldset style="border:1px solid #8884;border-radius:8px;margin:.6rem 0;padding:.6rem">
        <legend><strong>Birthday</strong> (a happy-birthday nudge once a year, around 9am)</legend>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="birthday" value="off"> Off</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="birthday" value="chat"> In chat</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="birthday" value="push"> Push notification</label>
        <label style="display:block;margin:.25rem 0"><input type="radio" name="birthday" value="call"> Phone call</label>
        <div style="margin-top:.5rem">
          <label for="bday-month">My birthday: month</label>
          <select id="bday-month"><option value="">--</option></select>
          <label for="bday-day">day</label>
          <select id="bday-day"><option value="">--</option></select>
        </div>
      </fieldset>
      <div style="margin:.6rem 0">
        <label for="phone">Phone number for the call option (10 digits, US):</label>
        <input id="phone" type="tel" inputmode="numeric" autocomplete="tel" placeholder="4175551234" style="padding:.5rem;border-radius:6px;border:1px solid #8886;max-width:14rem">
        <p class="muted">Calls cost the site a few pennies each; push and in-chat are free. Calls announce themselves as AI, like every Kade-AI call.</p>
      </div>
      <button class="btn" id="btn-save" type="submit" disabled>Save my choices (loading&hellip;)</button>
      <button class="btn" id="btn-test" type="button" style="background:#555">Send me a test nudge</button>
    </form>
  </div>

  <div class="card">
    <h2>Family check-in calls</h2>
    <p class="muted">Character calls to a registered family member on a schedule you choose &mdash; the character calls them, chats warmly, and a written report of how they're doing comes back to you as a nudge. Each call costs about 5&ndash;10 cents (a daily schedule is a few dollars a month), billed to your Usage &amp; Balance tab. Calls run between 8am and 9pm Central. You can also just tell any character, "set up a daily check-in call for Dad at 10."</p>
    <div id="wellList" aria-live="polite"><p class="muted">Loading&hellip;</p></div>
    <form id="wellForm" style="margin-top:.8rem;">
      <h3 style="margin:.4rem 0;">New check-in schedule</h3>
      <label>Who (registered family)
        <select id="wWho" required></select>
      </label>
      <label style="margin-left:.8rem;">Time (Central)
        <input type="time" id="wTime" required value="10:00">
      </label>
      <fieldset style="border:0;padding:.4rem 0;margin:0;">
        <legend style="font-weight:600;">Days</legend>
        <label><input type="radio" name="wDays" value="daily" checked> Every day</label>
        <label style="margin-left:.7rem;"><input type="radio" name="wDays" value="custom"> Pick days:</label>
        <span id="wDayBoxes"></span>
      </fieldset>
      <label style="display:block;">Anything to weave in or listen for (optional)
        <input type="text" id="wTopics" maxlength="600" style="width:100%;" placeholder="ask about his garden, make sure he's eating okay">
      </label>
      <button class="btn" id="wCreate" type="submit">Create schedule (starts paused until you test it)</button>
    </form>
    <p class="muted" id="wellNote">New schedules start PAUSED. Use "Call me as a test" on the schedule to hear exactly what your person will hear, then Resume it.</p>
  </div>

  <div class="card">
    <h2>Character check-ins (Kade-AI iPhone app)</h2>
    <p class="muted">Beyond reminders you set yourself, any character can reach out and check on YOU the way they choose to &mdash; right now, or on a repeating schedule. Just ask one directly: <em>"text me every evening at 6"</em> sets up a recurring check-in; <em>"send me a note that says goodnight"</em> fires one immediately. Ask what schedules you have going, and pause or cancel any of them in chat &mdash; no form to fill out here. This rides your <strong>Kade-AI iPhone app's</strong> notifications (the permission prompt it shows the first time you open it) rather than the browser push above, so it needs that app specifically. Free, and it shares the same quiet hours and daily caps as everything else on this page.</p>
  </div>

  <div class="card">
    <h2>What's New announcements</h2>
    <p class="muted">Platform news sent to the whole family. The push notification is just the headline &mdash; the full text lives here (and in Help, under What's New).</p>
    <div id="announcements" aria-live="polite"><p class="muted">Nothing yet.</p></div>
  </div>

  <div class="card">
    <h2>Recent nudges</h2>
    <div id="recent" aria-live="polite"><p class="muted">Nothing yet.</p></div>
  </div>
  <footer class="muted">Reminders live as memory cards too &mdash; you can see and delete them in any chat's side panel under Memories.</footer>
<script>
  var TOKEN=null, CFG=null;
  function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];}); }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  async function apiGet(p){ var r=await fetch(p,{headers:{Authorization:'Bearer '+TOKEN}}); if(!r.ok) throw new Error(await r.text()); return r.json(); }
  async function apiPost(p,body){ var r=await fetch(p,{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body||{})}); if(!r.ok) throw new Error(await r.text()); return r.json(); }
  function say(msg, err){ var el=document.getElementById('status'); el.textContent=msg; el.className='status'+(err?' err':''); }
  function b64ToU8(base64){ var pad='='.repeat((4-base64.length%4)%4); var b=(base64+pad).replace(/-/g,'+').replace(/_/g,'/'); var raw=atob(b); var arr=new Uint8Array(raw.length); for(var i=0;i<raw.length;i++){arr[i]=raw.charCodeAt(i);} return arr; }
  /* Nov 29 2026: the site replaced its push key after the break-in. A subscription made with the old
   * key can never deliver again, and the old key is in other hands, so this device drops it. */
  function subKey(sub){ try{ var k=sub&&sub.options&&sub.options.applicationServerKey; if(!k){ return null; } var u=new Uint8Array(k), s=''; for(var i=0;i<u.length;i++){ s+=String.fromCharCode(u[i]); } return btoa(s).split('+').join('-').split('/').join('_').replace(/=+$/,''); }catch(e){ return null; } }
  function isStaleSub(sub){ var k=subKey(sub); return !!(k && CFG && CFG.vapidPublicKey && k!==String(CFG.vapidPublicKey).replace(/=+$/,'')); }
  async function dropStaleSub(reg){ var sub=await reg.pushManager.getSubscription(); if(sub && isStaleSub(sub)){ try{ await sub.unsubscribe(); }catch(e){} return true; } return false; }

  var mSel=document.getElementById('bday-month'), dSel=document.getElementById('bday-day');
  ['January','February','March','April','May','June','July','August','September','October','November','December'].forEach(function(n,i){ var o=document.createElement('option'); o.value=String(i+1).padStart(2,'0'); o.textContent=n; mSel.appendChild(o); });
  for(var i=1;i<=31;i++){ var o=document.createElement('option'); o.value=String(i).padStart(2,'0'); o.textContent=i; dSel.appendChild(o); }

  async function refreshPushState(){
    var stateEl=document.getElementById('push-state'), on=document.getElementById('btn-push'), off=document.getElementById('btn-push-off');
    if(window.Capacitor && window.Capacitor.isNativePlatform && window.Capacitor.isNativePlatform()){
      stateEl.textContent='You are in the Kade-AI app, so your phone notifications are handled by the app itself — you already turned them on the first time you opened it. The button below is only for using Kade-AI in a plain web browser, so it is switched off here.';
      on.disabled=true; on.hidden=true; if(off){ off.hidden=true; } return;
    }
    if(!('serviceWorker' in navigator) || !('PushManager' in window)){
      stateEl.textContent='This browser cannot do push. On iPhone: add Kade-AI to your Home Screen from Safari first, then open it from there.';
      on.disabled=true; return;
    }
    if(!CFG || !CFG.pushConfigured){ stateEl.textContent='Push is not switched on server-side yet.'; on.disabled=true; return; }
    try{
      var reg=await navigator.serviceWorker.ready;
      var dropped=await dropStaleSub(reg);
      var sub=await reg.pushManager.getSubscription();
      if(sub){ stateEl.textContent='Push is ON for this device.'; off.hidden=false; }
      else if(dropped){ stateEl.textContent='Push needs turning on again on this device: the site changed its notification key for security. Press Turn on push for this device.'; }
      else { stateEl.textContent='Push is not set up on this device yet.'; }
    }catch(e){ stateEl.textContent='Could not check push state: '+e.message; }
  }

  document.getElementById('btn-push').addEventListener('click', async function(){
    try{
      say('Asking this device for permission…');
      var perm=await Notification.requestPermission();
      if(perm!=='granted'){ say('Permission was not granted. On iPhone, make sure you opened the Home Screen app, not Safari.', true); return; }
      var reg=await navigator.serviceWorker.ready;
      await dropStaleSub(reg);
      var opts={ userVisibleOnly:true, applicationServerKey: b64ToU8(CFG.vapidPublicKey) };
      var sub;
      try{ sub=await reg.pushManager.subscribe(opts); }
      catch(err){
        /* A browser that cannot tell which key an old subscription used refuses here instead: drop it and try once more. */
        if(!err || err.name!=='InvalidStateError'){ throw err; }
        var old=await reg.pushManager.getSubscription(); if(old){ await old.unsubscribe(); }
        sub=await reg.pushManager.subscribe(opts);
      }
      await apiPost('/api/kade/nudges/subscribe',{subscription: sub.toJSON(), vapidKey: CFG.vapidPublicKey});
      say('Push is on for this device. Send yourself a test nudge to hear it land.');
      refreshPushState();
    }catch(e){ say('Could not turn on push: '+e.message, true); }
  });
  document.getElementById('btn-push-off').addEventListener('click', async function(){
    try{
      var reg=await navigator.serviceWorker.ready;
      var sub=await reg.pushManager.getSubscription();
      if(sub){ await sub.unsubscribe(); }
      await apiPost('/api/kade/nudges/unsubscribe',{});
      say('Push is off everywhere for your account.');
      refreshPushState();
    }catch(e){ say('Could not turn push off: '+e.message, true); }
  });

  document.getElementById('prefs-form').addEventListener('submit', async function(ev){
    ev.preventDefault();
    try{
      var rem=(document.querySelector('input[name=reminders]:checked')||{}).value||'chat';
      var bd=(document.querySelector('input[name=birthday]:checked')||{}).value||'off';
      var bdate=(mSel.value&&dSel.value)?(mSel.value+'-'+dSel.value):'';
      var phone=document.getElementById('phone').value||'';
      await apiPost('/api/kade/nudges/prefs',{reminders:rem,birthday:bd,birthdayDate:bdate,phone:phone});
      say('Saved. Nudges will use these choices from now on.');
    }catch(e){ say('Could not save: '+e.message, true); }
  });
  document.getElementById('btn-test').addEventListener('click', async function(){
    try{ say('Sending a test nudge…'); var r=await apiPost('/api/kade/nudges/test',{}); say('Test sent via the "'+r.channel+'" channel.'+(r.channel==='chat'?' Open any chat and the character will pass it along.':'')); loadRecent(); }
    catch(e){ say('Test failed: '+e.message, true); }
  });

  async function loadRecent(){
    try{
      var d=await apiGet('/api/kade/nudges/prefs');
      var wrap=document.getElementById('recent');
      if(!d.recent || !d.recent.length){ wrap.innerHTML='<p class="muted">Nothing yet.</p>'; return; }
      wrap.innerHTML='';
      d.recent.forEach(function(n){
        var p=document.createElement('p');
        var when=new Date(n.createdAt).toLocaleString('en-US');
        p.innerHTML='<strong>'+esc(n.type)+'</strong> via '+esc(n.channel)+(n.deliveredAt?'':' (waiting for your next chat)')+' &mdash; '+esc(n.text)+' <span class="muted">('+esc(when)+')</span>';
        wrap.appendChild(p);
      });
    }catch(e){ /* non-fatal */ }
  }

  /* ---- What's New announcements (Part 112) ---- */
  async function loadAnnouncements(){
    try{
      var d=await apiGet('/api/kade/announcements');
      var wrap=document.getElementById('announcements');
      var rows=(d&&d.broadcasts)||[];
      if(!rows.length){ wrap.innerHTML='<p class="muted">Nothing yet.</p>'; return; }
      wrap.innerHTML='';
      rows.forEach(function(a){
        var p=document.createElement('p');
        var when=a.ts?new Date(a.ts).toLocaleString('en-US'):'';
        p.innerHTML='<strong>'+esc(a.title||'Kade-AI')+'</strong> <span class="muted">('+esc(when)+')</span><br>'+esc(a.body||'');
        if(a.kadeRoute === 'agent-chat' && /^agent_[A-Za-z0-9_-]{1,100}$/.test(a.kadeAgentId || '')){
          var link=document.createElement('a'); link.textContent='Chat with ' + (a.agentName || 'this character');
          link.href='/c/new?agent_id=' + encodeURIComponent(a.kadeAgentId); link.style.minHeight='44px'; link.style.display='inline-flex'; link.style.alignItems='center';
          p.appendChild(document.createElement('br')); p.appendChild(link);
        }
        wrap.appendChild(p);
      });
    }catch(e){ /* non-fatal */ }
  }
  loadAnnouncements();

  /* ---- Family check-in calls (July 11 2026) ---- */
  var DAYNAMES=['mon','tue','wed','thu','fri','sat','sun'];
  function wellDayBoxes(){
    var span=document.getElementById('wDayBoxes');
    DAYNAMES.forEach(function(d){
      var l=document.createElement('label'); l.style.marginLeft='.45rem';
      var c=document.createElement('input'); c.type='checkbox'; c.value=d; c.className='wDayBox';
      c.addEventListener('change',function(){ document.querySelector('input[name=wDays][value=custom]').checked=true; });
      l.appendChild(c); l.appendChild(document.createTextNode(' '+d));
      span.appendChild(l);
    });
  }
  async function wellLoad(){
    var wrap=document.getElementById('wellList');
    try{
      var d=await apiGet('/api/kade/wellness');
      var rows=d.schedules||[];
      if(!rows.length){ wrap.innerHTML='<p class="muted">No check-in schedules yet.</p>'; return; }
      wrap.innerHTML='';
      rows.forEach(function(w){
        var div=document.createElement('div');
        div.style.cssText='padding:.6rem 0;border-bottom:1px solid rgba(128,128,128,.25);';
        var days=w.days==='daily'?'every day':(Array.isArray(w.days)?w.days.join(', '):String(w.days));
        var head=document.createElement('p'); head.style.margin='0 0 .3rem';
        head.innerHTML='<strong>'+esc(w.targetName)+'</strong> &mdash; '+esc(days)+' at '+esc(w.time)+' Central with '+esc(w.agentName)+
          (w.topics?(' <span class="muted">(topics: '+esc(w.topics)+')</span>'):'')+
          ' &mdash; <strong>'+(w.enabled?'ACTIVE':'PAUSED')+'</strong>'+
          (w.lastRun?(' <span class="muted">&middot; last ran '+esc(w.lastRun)+'</span>'):' <span class="muted">&middot; never run yet</span>')+
          (w.enrolledBy&&w.enrolledBy.userName?(' <span class="muted">&middot; set up by '+esc(w.enrolledBy.userName)+'</span>'):'');
        div.appendChild(head);
        function mkBtn(txt,fn){ var b=document.createElement('button'); b.type='button'; b.className='btn'; b.style.cssText='background:#555;margin-right:.5rem;padding:.45rem .8rem;font-size:.9rem;'; b.textContent=txt; b.addEventListener('click',async function(){ b.disabled=true; try{ await fn(); await wellLoad(); }catch(e){ say('Check-in change failed: '+e.message,true); b.disabled=false; } }); return b; }
        div.appendChild(mkBtn(w.enabled?'Pause':'Resume',function(){ return apiPost('/api/kade/wellness',{action:'toggle',id:w.id,enabled:!w.enabled}); }));
        div.appendChild(mkBtn('Call now as a test',async function(){ var r=await apiPost('/api/kade/wellness',{action:'fire',id:w.id}); say(r.note||'Test call dialing.'); }));
        div.appendChild(mkBtn('Delete',function(){ if(!confirm('Delete the check-in schedule for '+w.targetName+'?')) return Promise.resolve(); return apiPost('/api/kade/wellness',{action:'delete',id:w.id}); }));
        wrap.appendChild(div);
      });
    }catch(e){ wrap.innerHTML='<p class="muted">Could not load schedules: '+esc(e.message)+'</p>'; }
  }
  async function wellInit(){
    wellDayBoxes();
    try{
      var d=await apiGet('/api/kade/wellness/people');
      var sel=document.getElementById('wWho');
      (d.people||[]).forEach(function(pp){ var o=document.createElement('option'); o.value=pp.name; o.textContent=pp.name; sel.appendChild(o); });
      if(!(d.people||[]).length){ var o=document.createElement('option'); o.textContent='(nobody registered yet — ask Kade)'; o.value=''; sel.appendChild(o); }
    }catch(e){}
    document.getElementById('wellForm').addEventListener('submit',async function(ev){
      ev.preventDefault();
      var who=document.getElementById('wWho').value;
      var time=document.getElementById('wTime').value;
      if(!who||!time){ say('Pick a person and a time first.',true); return; }
      var days='daily';
      if(document.querySelector('input[name=wDays][value=custom]').checked){
        var picked=[].slice.call(document.querySelectorAll('.wDayBox:checked')).map(function(c){return c.value;});
        if(!picked.length){ say('Pick at least one day (or choose Every day).',true); return; }
        days=picked.join(',');
      }
      try{
        var r=await apiPost('/api/kade/wellness',{who:who,time:time,days:days,topics:document.getElementById('wTopics').value,enabled:false});
        say('Schedule created for '+((r.schedule&&r.schedule.targetName)||who)+' — it starts PAUSED. Use "Call now as a test" to hear one, then Resume.');
        wellLoad();
      }catch(e){ say('Could not create the schedule: '+e.message,true); }
    });
    wellLoad();
  }

  (async function init(){
    TOKEN=await getToken();
    if(!TOKEN){ say('Please sign in on the main site first, then reload this page.', true); return; }
    try{
      CFG=await apiGet('/api/kade/nudges/config');
      var d=await apiGet('/api/kade/nudges/prefs');
      var p=d.prefs||{};
      var remEl=document.querySelector('input[name=reminders][value='+(p.reminders||'chat')+']'); if(remEl){ remEl.checked=true; }
      var bdEl=document.querySelector('input[name=birthday][value='+(p.birthday||'off')+']'); if(bdEl){ bdEl.checked=true; }
      if(p.birthdayDate && /^\\d{2}-\\d{2}$/.test(p.birthdayDate)){ mSel.value=p.birthdayDate.slice(0,2); dSel.value=p.birthdayDate.slice(3,5); }
      if(p.phone){ document.getElementById('phone').value=p.phone; }
      /* July 13 2026 wipe guard: only arm Save once the saved values are IN the
       * form — saving an unhydrated form silently blanked phone + birthday. */
      var saveBtn=document.getElementById('btn-save'); saveBtn.disabled=false; saveBtn.textContent='Save my choices';
      say('Loaded. '+(d.pushSubscriptions?('Push is on for '+d.pushSubscriptions+' device(s).'):'Push is not set up yet — in-chat delivery works regardless.'));
      refreshPushState(); loadRecent(); wellInit();
    }catch(e){ say('Could not load your saved settings — reload the page before saving, or your saved phone and birthday could be lost: '+e.message, true); }
  })();
</script>
</body></html>`;

/* ---------------------------------------------------------------------------
 * /describe — SHARE-TO-DESCRIBE (July 11 2026). Blind-first: big Play button,
 * aria-live status, auto-read attempt, reminder offers for detected dates,
 * in-page picker, and the iPhone share-sheet Shortcut setup (iOS Safari has
 * no Web Share Target; Android installed PWAs share straight in).
 * ------------------------------------------------------------------------- */
const describeHtml = `<!doctype html><html lang="en"><head><title>Describe — Kade-AI</title>${SHARED_HEAD}
<style>
  .playbtn { font-size:1.35rem; font-weight:700; padding:1rem 2.2rem; border-radius:14px;
    border:0; background:#1d55d0; color:#fff; cursor:pointer; }
  .playbtn:focus-visible, button:focus-visible, .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  button.small { font-size:1rem; padding:.6rem 1.1rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; cursor:pointer; }
  @media (prefers-color-scheme: dark){ button.small{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px;
    background:#1f7a49; color:#fff; cursor:pointer; }
  #descText { font-size:1.12rem; }
  .datebtn { display:block; width:100%; text-align:left; margin:.4rem 0; font-size:1rem;
    padding:.7rem 1rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; cursor:pointer; }
  @media (prefers-color-scheme: dark){ .datebtn{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  code.tok { user-select:all; word-break:break-all; display:block; padding:.5rem; background:#eef1f4; border-radius:8px; }
  @media (prefers-color-scheme: dark){ code.tok{ background:#24272f; } }
</style>
</head><body>
<a class="back" href="/home">&larr; Back to Kade-AI</a>
<h1>Describe</h1>
<section class="card" aria-label="Create a described video"><h2>A video you can listen to</h2><p>Add timed spoken descriptions to an uploaded video or YouTube link, then download the described video or its audio. Narration is included. Metered video analysis uses your account balance after you confirm the price.</p><a class="btn" href="/described-video">Make a described video</a></section>
<h2>Words about a photo, paper or clip</h2>
<p class="muted">Described video, above, gives you a narrated track to listen to. Describe, here, gives you words: share, pick, or paste a photo, video, PDF, Word file, or text file — I will describe it or read it to you.</p>
<div id="status" class="status" role="status" aria-live="polite">Loading&hellip;</div>
<div id="controls" style="display:none; margin:1rem 0;">
  <button id="playBtn" class="playbtn" type="button">Play</button>
  <button id="stopBtn" class="small" type="button" style="margin-left:.6rem;">Stop</button>
  <label style="margin-left:.9rem;">Speed
    <select id="speed" aria-label="Reading speed">
      <option value="0.75" aria-label="0.75 times">0.75x</option>
      <option value="0.8" aria-label="0.8 times">0.8x</option>
      <option value="0.9" aria-label="0.9 times">0.9x</option>
      <option value="1" aria-label="Normal" selected>1x</option>
      <option value="1.1" aria-label="1.1 times">1.1x</option>
      <option value="1.2" aria-label="1.2 times">1.2x</option>
      <option value="1.3" aria-label="1.3 times">1.3x</option>
      <option value="1.4" aria-label="1.4 times">1.4x</option>
      <option value="1.5" aria-label="1.5 times">1.5x</option>
    </select>
  </label>
</div>
<section id="resultSec" aria-label="Description" style="display:none;" class="card">
  <h2 id="resultTitle">Description</h2>
  <div id="descText"></div>
</section>
<section id="datesSec" aria-label="Dates found in this document" style="display:none;" class="card">
  <h2>Dates I spotted</h2>
  <p class="muted">Want me to remind you? Each button saves a reminder card — it will nudge you the way you chose on the Notifications page.</p>
  <div id="dateBtns"></div>
</section>
<section class="card" aria-label="Describe something">
  <h2>Describe another</h2>
  <label class="pickbtn" for="pick">Choose a photo or document</label>
  <input type="file" id="pick" accept="image/*,video/*,application/pdf,.pdf,.docx,.txt,.md,.csv,text/plain" style="position:absolute;width:1px;height:1px;opacity:0;">
  <button id="pasteBtn" class="small" type="button" style="margin-left:.8rem;">Paste from the clipboard</button>
  <p class="muted" id="pasteHint">You can also paste a copied photo or file straight onto this page (Ctrl+V, or Command+V on a Mac), or drag one here and drop it.</p>
</section>
<section class="card" aria-label="Set up sharing from your phone">
  <h2>Share straight from your phone</h2>
  <p><strong>Android:</strong> install Kade-AI (Add to Home Screen in Chrome) and "Kade-AI" appears right in the share menu for photos and files — nothing else to set up.</p>
  <details>
    <summary style="font-weight:700; cursor:pointer;">iPhone: add "Describe with Kade-AI" to your share sheet (one-time setup)</summary>
    <div id="iosSetup"><p class="muted">Sign in to see your personal setup link.</p></div>
  </details>
</section>
<footer class="muted">Descriptions cost about a tenth of a cent each — they land on your Usage &amp; Balance page like everything else.</footer>
<script>
(function(){
  var TOKEN=null, shareId=null, result=null;
  var qs=new URLSearchParams(location.search);
  shareId=qs.get('id');
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }

  /* ---------- speech: platform TTS when signed in, device voice otherwise ---------- */
  var chunks=[], qi=0, playing=false, paused=false, curAudio=null, blobCache={};
  function chunkText(s){
    var out=[], cur='';
    var parts=String(s).replace(/\s+/g,' ').split(/(?<=[.!?])\s+/);
    for(var i=0;i<parts.length;i++){
      if((cur+' '+parts[i]).length>600){ if(cur)out.push(cur); cur=parts[i]; }
      else cur=cur?cur+' '+parts[i]:parts[i];
    }
    if(cur)out.push(cur);
    return out.filter(function(x){return x.trim();});
  }
  function speed(){ return Number(document.getElementById('speed').value)||1; }
  /* Oct 30 2026: a clip is kept under its speed too, so a clip fetched at the old number never
   * plays after Speed changes, and going back to that number costs no second fetch. */
  async function fetchClip(i){
    var s=speed(), key=i+'@'+s;
    if(blobCache[key])return blobCache[key];
    var fd=new FormData();
    fd.append('input',chunks[i]);
    fd.append('speed',String(s));
    var r=await fetch('/api/files/speech/tts/manual',{method:'POST',headers:{Authorization:'Bearer '+TOKEN},body:fd});
    if(!r.ok)throw new Error('tts '+r.status);
    var b=await r.blob();
    blobCache[key]=URL.createObjectURL(b);
    return blobCache[key];
  }
  function stopAll(){
    playing=false; paused=false; qi=0;
    if(curAudio){ curAudio.pause(); curAudio=null; }
    try{ speechSynthesis.cancel(); }catch(e){}
    document.getElementById('playBtn').textContent='Play';
  }
  async function playFrom(i){
    if(!chunks.length)return;
    playing=true; paused=false;
    document.getElementById('playBtn').textContent='Pause';
    if(TOKEN){
      for(qi=i; qi<chunks.length && playing; ){
        var idx=qi;
        try{
          var url=await fetchClip(idx);
          if(!playing || qi!==idx)break;
          await new Promise(function(res,rej){
            curAudio=new Audio(url);
            curAudio.onended=function(){res();};
            curAudio.onerror=function(){rej(new Error('audio'));};
            curAudio.play().then(function(){ if(chunks[idx+1])fetchClip(idx+1).catch(function(){}); }).catch(rej);
          });
          if(!playing)break;
          qi++;
        }catch(e){ TOKEN=null; break; } /* fall through to device voice */
      }
      if(playing && qi>=chunks.length){ stopAll(); setStatus('Done reading.'); return; }
      if(!TOKEN && playing){ playFrom(qi); return; }
    } else {
      var remaining=chunks.slice(i).join(' ');
      var u=new SpeechSynthesisUtterance(remaining);
      u.rate=speed();
      u.onend=function(){ if(playing){ stopAll(); setStatus('Done reading.'); } };
      try{ speechSynthesis.cancel(); speechSynthesis.speak(u); }catch(e){ setStatus('This browser cannot speak — the text is written out below.',true); }
    }
  }
  document.getElementById('playBtn').addEventListener('click',function(){
    if(!playing){ playFrom(qi||0); return; }
    if(TOKEN){
      if(paused){ paused=false; if(curAudio)curAudio.play(); this.textContent='Pause'; }
      else { paused=true; if(curAudio)curAudio.pause(); this.textContent='Play'; }
    } else {
      if(paused){ paused=false; try{speechSynthesis.resume();}catch(e){} this.textContent='Pause'; }
      else { paused=true; try{speechSynthesis.pause();}catch(e){} this.textContent='Play'; }
    }
  });
  document.getElementById('stopBtn').addEventListener('click',function(){ stopAll(); setStatus('Stopped.'); });

  /* ---------- render ---------- */
  function speakable(){
    if(!result)return '';
    var t=result.description||'';
    if(result.readText){ t+=' ... Now the full text. ... '+result.readText; }
    return t;
  }
  function render(){
    var sec=document.getElementById('resultSec');
    var kindWord=result.kind==='image'?'photo':(result.kind==='video'?'video':'document');
    document.getElementById('resultTitle').textContent=
      'Your '+kindWord+(result.name?' — '+result.name:'');
    var d=document.getElementById('descText');
    d.textContent='';
    var p1=document.createElement('p'); p1.textContent=result.description; d.appendChild(p1);
    if(result.readText){
      var h=document.createElement('h3'); h.textContent='Full text'; d.appendChild(h);
      var p2=document.createElement('p'); p2.textContent=result.readText; d.appendChild(p2);
    }
    sec.style.display='';
    document.getElementById('controls').style.display='';
    chunks=chunkText(speakable()); qi=0; blobCache={};
    if(result.dates && result.dates.length){
      var wrap=document.getElementById('dateBtns'); wrap.textContent='';
      result.dates.forEach(function(dt){
        var b=document.createElement('button');
        b.type='button'; b.className='datebtn';
        b.textContent='Save reminder — '+dt.label+' on '+dt.when+' (Central)';
        b.addEventListener('click',async function(){
          b.disabled=true; b.textContent='Saving…';
          try{
            var r=await fetch('/api/kade/describe/reminder',{method:'POST',
              headers:Object.assign({'Content-Type':'application/json'},TOKEN?{Authorization:'Bearer '+TOKEN}:{}),
              body:JSON.stringify({id:shareId,when:dt.when,label:dt.label})});
            var j=await r.json();
            if(!r.ok)throw new Error(j.error||'failed');
            b.textContent='Saved — I will remind you: '+dt.label;
            setStatus('Reminder saved for '+dt.when+' Central.');
          }catch(e){ b.disabled=false; b.textContent='Save reminder — '+dt.label+' on '+dt.when+' (try again)'; setStatus('Could not save that reminder: '+e.message,true); }
        });
        wrap.appendChild(b);
      });
      document.getElementById('datesSec').style.display='';
    }
    var pb=document.getElementById('playBtn');
    pb.focus();
    playFrom(0); /* autoplay attempt; browsers may require one press of Play */
  }

  async function run(){
    setStatus('Describing — this usually takes a few seconds…');
    try{
      var r=await fetch('/api/kade/describe/run',{method:'POST',
        headers:Object.assign({'Content-Type':'application/json'},TOKEN?{Authorization:'Bearer '+TOKEN}:{}),
        body:JSON.stringify({id:shareId})});
      var j=await r.json();
      if(r.status===401){ setStatus('Please sign in to Kade-AI first, then share it again.',true); return; }
      if(!r.ok)throw new Error(j.error||('error '+r.status));
      result=j;
      setStatus(qs.get('more')?'Done. You shared more than one file — I described the first one; one at a time for now.':'Done.');
      render();
    }catch(e){ setStatus(e.message,true); }
  }

  async function uploadPicked(f){
    if(!TOKEN){ setStatus('Please sign in to Kade-AI first (open the app and log in), then come back.',true); return; }
    setStatus('Uploading '+f.name+'…');
    try{
      var fd=new FormData(); fd.append('media',f,f.name);
      var r=await fetch('/api/kade/describe/upload',{method:'POST',headers:{Authorization:'Bearer '+TOKEN},body:fd});
      var j=await r.json();
      if(!r.ok)throw new Error(j.error||('upload '+r.status));
      shareId=j.id; stopAll();
      document.getElementById('resultSec').style.display='none';
      document.getElementById('datesSec').style.display='none';
      run();
    }catch(e){ setStatus('Upload failed: '+e.message,true); }
  }
  document.getElementById('pick').addEventListener('change',function(){
    if(this.files && this.files[0]) uploadPicked(this.files[0]);
  });

  /* Sep 12 2026 (Amber A's report): paste and drop, not only the picker.
     Safari sometimes fills clipboardData.items but leaves .files empty, so
     both are read. Pasted screenshots arrive nameless ("image.png"/"blob");
     they get a real name so the upload and the status line read sensibly. */
  function filesFrom(dt){
    var out=[];
    if(!dt) return out;
    if(dt.files && dt.files.length){ for(var i=0;i<dt.files.length;i++){ out.push(dt.files[i]); } return out; }
    if(dt.items){ for(var j=0;j<dt.items.length;j++){ var it=dt.items[j]; if(it.kind==='file'){ var f=it.getAsFile(); if(f) out.push(f); } } }
    return out;
  }
  function extFor(type){
    var t=(type||'').toLowerCase();
    if(t==='image/jpeg') return 'jpg';
    if(t==='application/pdf') return 'pdf';
    if(t==='text/plain') return 'txt';
    var tail=t.split('/')[1]||'bin';
    return tail.split('+')[0].split(';')[0]||'bin';
  }
  function named(f){
    if(f.name && f.name!=='image.png' && f.name!=='blob' && f.name.indexOf('.')>0) return f;
    try{ return new File([f],'pasted-'+Date.now()+'.'+extFor(f.type),{type:f.type}); }catch(e){ return f; }
  }
  document.addEventListener('paste',function(ev){
    var fs=filesFrom(ev.clipboardData);
    if(!fs.length) return;
    ev.preventDefault();
    uploadPicked(named(fs[0]));
  });
  ['dragenter','dragover'].forEach(function(n){
    document.addEventListener(n,function(ev){ ev.preventDefault(); if(ev.dataTransfer) ev.dataTransfer.dropEffect='copy'; });
  });
  document.addEventListener('drop',function(ev){
    ev.preventDefault();
    var fs=filesFrom(ev.dataTransfer);
    if(fs.length) uploadPicked(named(fs[0]));
  });
  document.getElementById('pasteBtn').addEventListener('click',async function(){
    if(!navigator.clipboard || !navigator.clipboard.read){
      setStatus('This browser will not hand a button the clipboard. Press Ctrl+V (Command+V on a Mac) anywhere on this page instead.',true); return;
    }
    try{
      var items=await navigator.clipboard.read();
      for(var i=0;i<items.length;i++){
        var types=items[i].types||[];
        for(var k=0;k<types.length;k++){
          var ty=types[k];
          if(ty.indexOf('image/')===0 || ty==='application/pdf'){
            var blob=await items[i].getType(ty);
            uploadPicked(new File([blob],'pasted-'+Date.now()+'.'+extFor(ty),{type:ty}));
            return;
          }
        }
      }
      setStatus('Nothing to paste yet. Copy a photo or a PDF first, then press this button again.',true);
    }catch(e){
      setStatus('Could not read the clipboard ('+(e && e.message ? e.message : e)+'). Press Ctrl+V (Command+V on a Mac) on this page instead.',true);
    }
  });

  async function iosSetup(){
    if(!TOKEN)return;
    try{
      var r=await fetch('/api/kade/describe/token',{headers:{Authorization:'Bearer '+TOKEN}});
      var j=await r.json();
      if(!r.ok)return;
      var el=document.getElementById('iosSetup');
      el.innerHTML='';
      var steps=[
        'Open the Shortcuts app and tap the plus button to make a new Shortcut.',
        'Tap the info button at the bottom, turn ON "Show in Share Sheet", then set the accepted types to Images, Media, PDFs, and Files.',
        'Add the action "Get Contents of URL". Set the URL to your personal link below. Change Method to POST, and under Request Body choose Form; add one Form field named media, set its type to File, and choose the Shortcut Input (the shared file) as its value.',
        'Add the action "Get Dictionary Value" — key: url — from the Contents of URL result.',
        'Add the action "Open URLs" with that value.',
        'Name it "Describe with Kade-AI" and you are done — from any photo or PDF, tap Share, then Describe with Kade-AI, and this page opens and starts reading.'
      ];
      var intro=document.createElement('p');
      intro.textContent='Your personal upload link (treat it like a password — it lets things be described on your account):';
      el.appendChild(intro);
      var code=document.createElement('code'); code.className='tok'; code.textContent=j.ingestUrl; el.appendChild(code);
      var copy=document.createElement('button'); copy.type='button'; copy.className='small'; copy.textContent='Copy my link';
      copy.style.margin='.5rem 0 1rem';
      copy.addEventListener('click',function(){ navigator.clipboard.writeText(j.ingestUrl).then(function(){ copy.textContent='Copied'; setTimeout(function(){copy.textContent='Copy my link';},2000); }); });
      el.appendChild(copy);
      var ol=document.createElement('ol');
      steps.forEach(function(t){ var li=document.createElement('li'); li.textContent=t; li.style.margin='.4rem 0'; ol.appendChild(li); });
      el.appendChild(ol);
    }catch(e){}
  }

  (async function init(){
    TOKEN=await getToken();
    var err=qs.get('err');
    if(err==='empty'){ setStatus('That share came through empty — try again and pick the actual photo or file.',true); return; }
    if(err==='share'){ setStatus('Something went wrong receiving that share — try again.',true); return; }
    iosSetup();
    if(shareId){ run(); }
    else if(TOKEN){ setStatus('Pick a photo or document below, paste one with Ctrl+V, or share one straight from your phone.'); }
    else { setStatus('Sign in to Kade-AI (open the app and log in), then come back to this page.',true); }
  })();
})();
</script>
</body></html>`;

const toolsHtml = `<!doctype html><html lang="en"><head><title>Tools — Kade-AI</title>${SHARED_HEAD}</head>
<body>
<main>
<a class="back" href="/c/new">&larr; Back to chat</a>
<h1>Tools</h1>
<p class="muted">Everything Kade-AI can do, in one place. Tap any one.</p>
<nav class="hublist" aria-label="Tools">
  <a class="hubitem" href="/transcribe"><span class="hicon" aria-hidden="true">🎙️</span><span><strong>Transcribe &amp; dictate</strong><small>Record or upload audio, get clean text, or organize it into notes</small></span></a>
  <a class="hubitem" href="/describe"><span class="hicon" aria-hidden="true">🖼️</span><span><strong>Describe</strong><small>Have any photo, video, PDF, or document described or read aloud</small></span></a>
  <a class="hubitem" href="/spotter"><span class="hicon" aria-hidden="true">👁️</span><span><strong>Your Spotter</strong><small>Set up your Spotter, who sees through your camera</small></span></a>
  <a class="hubitem" href="/lounge"><span class="hicon" aria-hidden="true">🎙️</span><span><strong>Kade's Clubhouse</strong><small>Live family voice rooms with a shared jukebox, private Hotel rooms, and character guests</small></span></a>
  <a class="hubitem" href="/debate-room"><span class="hicon" aria-hidden="true">🗣️</span><span><strong>Debate Room</strong><small>Put characters in a room with a topic and jump in</small></span></a>
  <a class="hubitem" href="/conversation-hall"><span class="hicon" aria-hidden="true">🏛️</span><span><strong>Conversation Hall</strong><small>The greatest hits people have shared from the Debate Room</small></span></a>
  <a class="hubitem" href="/parlor"><span class="hicon" aria-hidden="true">🎲</span><span><strong>The Parlor</strong><small>Every game on a menu, a lobby of open tables, party tables with friends, and the family standings</small></span></a>
  <a class="hubitem" href="/matchmaker"><span class="hicon" aria-hidden="true">💘</span><span><strong>Matchmaker</strong><small>Five quick questions to match you with characters</small></span></a>
  <a class="hubitem" href="/wall-of-fame"><span class="hicon" aria-hidden="true">🏆</span><span><strong>Wall of Fame</strong><small>Creations everyone has chosen to share</small></span></a>
  <a class="hubitem" href="/my-creations"><span class="hicon" aria-hidden="true">🎨</span><span><strong>My Creations</strong><small>Every video and image you have made, with downloads</small></span></a>
</nav>
</main>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
</body></html>`;

const youHtml = `<!doctype html><html lang="en"><head><title>You — Kade-AI</title>${SHARED_HEAD}</head>
<body>
<main>
<a class="back" href="/c/new">&larr; Back to chat</a>
<h1>You</h1>
<p class="muted">Your account and settings.</p>
<nav class="hublist" aria-label="Your account">
  <a class="hubitem" href="/change-password"><span class="hicon" aria-hidden="true">🔑</span><span><strong>Change Your Password</strong><small>Pick a new password for signing in on the website and in the app</small></span></a>
  <a class="hubitem" href="/feed-the-server"><span class="hicon" aria-hidden="true">💳</span><span><strong>Donate &mdash; Feed the Server</strong><small>See your usage and balance, and chip in to keep this running</small></span></a>
  <a class="hubitem" href="/notifications"><span class="hicon" aria-hidden="true">🔔</span><span><strong>Notifications &amp; Reminders</strong><small>Birthday nudges and reminders — in chat, push, or by phone</small></span></a>
  <a class="hubitem" href="/pronunciation-dictionary"><span class="hicon" aria-hidden="true">🗣️</span><span><strong>Pronunciation Dictionary</strong><small>Teach Kade-AI how to say names or words you use</small></span></a>
  <a class="hubitem" href="/logbook"><span class="hicon" aria-hidden="true">📔</span><span><strong>Your Logbook</strong><small>The dated record your characters keep of your days &mdash; browse, add, or forget entries</small></span></a>
  <a class="hubitem" href="/brief"><span class="hicon" aria-hidden="true">🌅</span><span><strong>Morning Brief</strong><small>One push a day from your character &mdash; your weather, a headline, your day ahead. Turn it on, pick your time</small></span></a>
  <a class="hubitem" href="#" id="exportLink"><span class="hicon" aria-hidden="true">📦</span><span><strong>Download Your Data</strong><small>Everything that's yours &mdash; memories, logbook, every conversation &mdash; as one zip you keep forever</small></span></a>
  <script>(function(){ var el=document.getElementById('exportLink'); el.addEventListener('click', async function(ev){ ev.preventDefault(); var small=el.querySelector('small'); var orig=small.textContent; small.textContent='Packing your zip — a few seconds…'; try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); var j=await r.json(); var t=j&&j.token; var resp=await fetch('/api/export/mine',{headers:{Authorization:'Bearer '+t}}); if(!resp.ok) throw new Error('export answered '+resp.status); var blob=await resp.blob(); var a=document.createElement('a'); a.href=URL.createObjectURL(blob); a.download='kade-ai-export.zip'; document.body.appendChild(a); a.click(); a.remove(); small.textContent='Done — check your downloads. '+orig; }catch(e){ small.textContent='Could not pack it just now — try again in a minute.'; } }); })();</script>
  <a class="hubitem" id="accessReqLink" href="/access-requests" style="display:none;"><span class="hicon" aria-hidden="true">🚪</span><span><strong>Access Requests</strong><small>People asking to join &mdash; approve or deny, the blessing text writes itself</small></span></a>
  <script>(async function(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return; var j=await r.json(); var t=j&&j.token; if(!t) return; var a=await fetch('/api/admin/access-requests?status=pending',{headers:{Authorization:'Bearer '+t}}); if(a.ok){ document.getElementById('accessReqLink').style.display=''; var d=await a.json(); var n=(d.requests||[]).length; if(n>0){ var small=document.querySelector('#accessReqLink small'); small.textContent = n+(n===1?' person is':' people are')+' waiting at the door right now'; } } }catch(e){} })();</script>
  <a class="hubitem" href="/help"><span class="hicon" aria-hidden="true">❓</span><span><strong>Help &amp; FAQ</strong><small>How everything works</small></span></a>
</nav>
<p class="muted" style="margin-top:1.25rem"><a href="/settings">Settings</a> (speech, accessibility, appearance) and <a href="/files">your files</a> have their own addresses now. Signing out is on <a href="/home">Home</a>.</p>
</main>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
</body></html>`;

const pronunciationDictionaryHtml = `<!doctype html><html lang="en"><head><title>Pronunciation Dictionary — Kade-AI</title>${SHARED_HEAD}
<style>
  .dict-row { display:flex; align-items:center; justify-content:space-between; gap:.75rem; padding:.75rem 0; border-bottom:1px solid #e3e6ea; flex-wrap:wrap; }
  @media (prefers-color-scheme: dark){ .dict-row{ border-color:#2c2f37; } }
  .dict-row:last-child { border-bottom:0; }
  .dict-term { font-weight:700; }
  .dict-pron { opacity:.8; }
  button.small { font-size:1rem; padding:.6rem 1.1rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; cursor:pointer; }
  @media (prefers-color-scheme: dark){ button.small{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  button.small:focus-visible { outline:4px solid #ffbf47; outline-offset:2px; }
  button.danger { border-color:#c0392b; color:#c0392b; }
  @media (prefers-color-scheme: dark){ button.danger{ color:#ff8f80; border-color:#7a2c22; } }
  form.addform label { display:block; font-weight:600; margin:.6rem 0 .3rem; }
  form.addform input[type=text] { width:100%; font-size:1rem; padding:.6rem .7rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; }
  @media (prefers-color-scheme: dark){ form.addform input[type=text]{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  form.addform input:focus-visible { outline:4px solid #ffbf47; outline-offset:2px; }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0;
    background:#1f7a49; color:#fff; cursor:pointer; }
  .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
</style>
</head><body>
<a class="back" href="/you">&larr; Back</a>
<h1>Pronunciation Dictionary</h1>
<p class="muted">A name or word Kade-AI mishears or says wrong? Add it once, spelled the way it sounds, and it is used everywhere: recognizing your voice on calls and in Transcribe, and reading it back correctly in voice messages and Spotter calls.</p>
<div id="status" class="status" role="status" aria-live="polite">Loading your dictionary&hellip;</div>
<section id="listSec" class="card" aria-label="Your words" style="display:none;">
  <h2>Your words</h2>
  <div id="list"></div>
</section>
<section class="card" aria-label="Add a word">
  <h2 id="formTitle">Add a word</h2>
  <form class="addform" id="addForm">
    <label for="term">Word, as it is normally spelled</label>
    <input type="text" id="term" name="term" autocomplete="off" required>
    <label for="pron">Respelling, for how it should sound</label>
    <input type="text" id="pron" name="pron" autocomplete="off" required placeholder="for example, Katie">
    <div style="margin-top:1rem;">
      <button class="pickbtn" type="submit" id="saveBtn">Save</button>
      <button class="small" type="button" id="cancelBtn" style="display:none; margin-left:.6rem;">Cancel</button>
    </div>
  </form>
</section>
<footer class="muted">&mdash; &copy; 2026 Kade Murdock &middot; Kade-AI</footer>
<script>
(function(){
  var TOKEN=null, entries=[], editingId=null;
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  async function apiGet(p){ var r=await fetch(p,{headers:{Authorization:'Bearer '+TOKEN}}); if(!r.ok) throw new Error(await r.text()); return r.json(); }
  async function apiPost(p,body){
    var r=await fetch(p,{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body||{})});
    if(!r.ok){ var t=await r.text(); var msg=t; try{ msg=JSON.parse(t).error||t; }catch(e){} throw new Error(msg); }
    return r.json();
  }
  async function apiDelete(p){ var r=await fetch(p,{method:'DELETE',headers:{Authorization:'Bearer '+TOKEN}}); if(!r.ok) throw new Error(await r.text()); return r.json(); }

  function renderList(){
    var listSec=document.getElementById('listSec'), list=document.getElementById('list');
    list.innerHTML='';
    if(!entries.length){ listSec.style.display='none'; return; }
    listSec.style.display='';
    entries.forEach(function(e){
      var row=document.createElement('div');
      row.className='dict-row';
      var text=document.createElement('div');
      var term=document.createElement('div'); term.className='dict-term'; term.textContent=e.term;
      var pron=document.createElement('div'); pron.className='dict-pron'; pron.textContent='sounds like: '+e.pronunciation;
      text.appendChild(term); text.appendChild(pron);
      var actions=document.createElement('div');
      var editBtn=document.createElement('button'); editBtn.type='button'; editBtn.className='small'; editBtn.textContent='Change';
      editBtn.setAttribute('aria-label','Change pronunciation for '+e.term);
      editBtn.addEventListener('click', function(){ startEdit(e); });
      var delBtn=document.createElement('button'); delBtn.type='button'; delBtn.className='small danger'; delBtn.textContent='Delete'; delBtn.style.marginLeft='.5rem';
      delBtn.setAttribute('aria-label','Delete '+e.term+' from your dictionary');
      delBtn.addEventListener('click', function(){ removeEntry(e); });
      actions.appendChild(editBtn); actions.appendChild(delBtn);
      row.appendChild(text); row.appendChild(actions);
      list.appendChild(row);
    });
  }

  function startEdit(e){
    editingId=e.id;
    document.getElementById('formTitle').textContent='Change pronunciation for "'+e.term+'"';
    var termInput=document.getElementById('term');
    termInput.value=e.term;
    termInput.disabled=true;
    document.getElementById('pron').value=e.pronunciation;
    document.getElementById('cancelBtn').style.display='';
    document.getElementById('pron').focus();
  }

  function resetForm(){
    editingId=null;
    document.getElementById('formTitle').textContent='Add a word';
    var termInput=document.getElementById('term');
    termInput.disabled=false;
    document.getElementById('addForm').reset();
    document.getElementById('cancelBtn').style.display='none';
  }

  async function removeEntry(e){
    if(!confirm('Remove "'+e.term+'" from your dictionary?')) return;
    try{
      await apiDelete('/api/kade/pronunciation-dictionary/'+encodeURIComponent(e.id));
      entries=entries.filter(function(x){ return x.id!==e.id; });
      renderList();
      setStatus('Removed "'+e.term+'".');
    }catch(err){
      setStatus('Could not remove that entry — try again.', true);
    }
  }

  async function load(){
    try{
      var data=await apiGet('/api/kade/pronunciation-dictionary');
      entries=data.entries||[];
      renderList();
      setStatus(entries.length ? ('You have '+entries.length+' word'+(entries.length===1?'':'s')+' in your dictionary.') : 'No words yet — add your first one below.');
    }catch(err){
      setStatus('Could not load your pronunciation dictionary — try again in a moment.', true);
    }
  }

  document.getElementById('cancelBtn').addEventListener('click', resetForm);
  document.getElementById('addForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    var term=document.getElementById('term').value.trim();
    var pron=document.getElementById('pron').value.trim();
    if(!term || !pron) return;
    var saveBtn=document.getElementById('saveBtn');
    saveBtn.disabled=true; saveBtn.textContent='Saving…';
    try{
      // POST's own response is just {entry:{term,pronunciation}} -- no id
      // (confirmed live: the id only comes back from GET, a real Mongo
      // _id assigned server-side). Re-fetching the canonical list rather
      // than trying to patch local state from this response is what
      // PronunciationDictionaryService.swift's saveEntry() already does
      // natively for the exact same reason -- matching that here rather
      // than pushing a locally-built object that would be missing the id
      // its own Delete/Change buttons need.
      await apiPost('/api/kade/pronunciation-dictionary', {term:term, pronunciation:pron});
      setStatus('Saved "'+term+'".');
      resetForm();
      await load();
    }catch(err){
      setStatus(err && err.message ? err.message : 'Could not save that entry — try again.', true);
    }
    saveBtn.disabled=false; saveBtn.textContent='Save';
  });

  (async function init(){
    TOKEN=await getToken();
    if(!TOKEN){ setStatus('Sign in to Kade-AI (open the app and log in), then come back to this page.', true); return; }
    await load();
  })();
})();
</script>
</body></html>`;

/* /kade-tabbar.js, for the pages that do not carry SHARED_HEAD (Spotter, Transcribe, the rooms,
 * Matchmaker). It is the shared head's own tab-bar CSS and builder, cut out by their markers, so
 * there is one tab bar and it cannot drift. */
const tabsBetween = (start, end) => {
  const from = SHARED_HEAD.indexOf(start);
  const to = SHARED_HEAD.indexOf(end);
  if (from === -1 || to <= from) throw new Error('kadePages: tab bar marker missing: ' + start);
  return SHARED_HEAD.slice(from + start.length, to);
};
const tabBarAsset = `(function(){
  if (window.__kadeTabsLoaded) return; window.__kadeTabsLoaded = true;
  var st = document.createElement('style'); st.textContent = ${JSON.stringify(tabsBetween('/*KADE-TABS-CSS*/', '/*KADE-TABS-CSS-END*/'))}; (document.head || document.documentElement).appendChild(st);
})();
${tabsBetween('/*KADE-TABS-JS*/', '/*KADE-TABS-END*/')}
`;

/* ADMIN LOGS VIEWER (session 21h). Drill-down: users -> their conversations ->
 * the messages, laid out like the user's own chat. Read-only support tool.
 * Reuses SHARED_HEAD's getToken()/apiGet()/styles; the API is admin-guarded. */
const logsHtml = `<!doctype html><html lang="en"><head><title>Kade-AI Logs</title>${SHARED_HEAD}
<style>
  .logrow { display:flex; justify-content:space-between; align-items:center; gap:.6rem;
    width:100%; text-align:left; padding:.8rem 1rem; border:1px solid #d9dde3; border-radius:12px;
    background:#fff; margin-bottom:.5rem; cursor:pointer; font:inherit; color:inherit; }
  .logrow:hover { border-color:#1d55d0; }
  .logrow:focus-visible { outline:3px solid #ffbf47; outline-offset:2px; }
  .logrow .meta { color:#5b6270; font-size:.82rem; white-space:nowrap; }
  .bubble { max-width:46rem; padding:.6rem .9rem; border-radius:14px; margin:.4rem 0; white-space:pre-wrap; }
  .bubble.user { background:#1d55d0; color:#fff; margin-left:auto; }
  .bubble.bot  { background:#eef1f6; color:#12151b; margin-right:auto; }
  .bubble .who { display:block; font-size:.72rem; font-weight:700; opacity:.85; margin-bottom:.15rem; }
  .bubble.playing { outline: 3px solid #ffb000; }
  .bubble .act { font-size:.8rem; margin:.4rem .4rem 0 0; }
  .bubble .ts  { display:block; font-size:.68rem; opacity:.7; margin-top:.2rem; }
  .crumbs { color:#5b6270; font-size:.9rem; margin:.2rem 0 1rem; }
  .crumbs button { font:inherit; color:#1d55d0; background:none; border:none; cursor:pointer; padding:0; }
  #search { width:100%; padding:.7rem .9rem; border:1px solid #d9dde3; border-radius:12px; font:inherit; margin-bottom:1rem; }
  @media (prefers-color-scheme: dark) {
    .logrow { background:#1a1d23; border-color:#2c2f37; } .logrow .meta { color:#9aa3b5; }
    .bubble.bot { background:#242832; color:#e6e9ef; } #search { background:#1a1d23; border-color:#2c2f37; color:#e6e9ef; }
  }
</style></head>
<body>
  <p><a class="back" href="/usage-dashboard" aria-label="Back to the dashboard">&larr; Back to dashboard</a></p>
  <h1>Logs</h1>
  <p class="muted">Admin view. Look up any user's conversations to see exactly what happened — the same layout they see.</p>
  <div id="status" class="status" role="status" aria-live="polite">Loading&hellip;</div>
  <main id="content" hidden>
    <div id="crumbs" class="crumbs" aria-live="polite"></div>
    <div id="usersView">
      <input id="search" type="search" placeholder="Search users by name or email" aria-label="Search users" />
      <div id="usersList"></div>
    </div>
    <div id="convosView" hidden><div id="convosList"></div></div>
    <div id="messagesView" hidden><div id="messagesList"></div></div>
  </main>
  <script>
    (function(){
      var status = document.getElementById('status');
      var content = document.getElementById('content');
      var usersView = document.getElementById('usersView');
      var convosView = document.getElementById('convosView');
      var messagesView = document.getElementById('messagesView');
      var crumbs = document.getElementById('crumbs');
      var allUsers = [];
      var token = null;

      function esc(s){ return String(s==null?'':s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
      function when(d){ if(!d) return ''; try { return new Date(d).toLocaleString(); } catch(e){ return ''; } }
      function show(view){ usersView.hidden = view!=='users'; convosView.hidden = view!=='convos'; messagesView.hidden = view!=='messages'; }

      function setCrumbs(parts){
        crumbs.innerHTML = '';
        parts.forEach(function(p, i){
          if(i) crumbs.appendChild(document.createTextNode('  ›  '));
          if(p.onClick){ var b=document.createElement('button'); b.textContent=p.label; b.onclick=p.onClick; crumbs.appendChild(b); }
          else { crumbs.appendChild(document.createTextNode(p.label)); }
        });
      }

      function renderUsers(list){
        var box = document.getElementById('usersList');
        if(!list.length){ box.innerHTML = '<p class="muted">No users found.</p>'; return; }
        box.innerHTML = '';
        list.forEach(function(u){
          var b = document.createElement('button');
          b.className = 'logrow';
          b.innerHTML = '<span>'+esc(u.name)+(u.role==='ADMIN'?' <span class="meta">(admin)</span>':'')+'<br><span class="meta">'+esc(u.email)+'</span></span>'+
                        '<span class="meta">'+u.convoCount+' chat'+(u.convoCount===1?'':'s')+'</span>';
          b.setAttribute('aria-label', u.name+', '+u.email+', '+u.convoCount+' conversations');
          b.onclick = function(){ openUser(u); };
          box.appendChild(b);
        });
      }

      function filterUsers(){
        var q = (document.getElementById('search').value||'').toLowerCase().trim();
        if(!q){ renderUsers(allUsers); return; }
        renderUsers(allUsers.filter(function(u){ return (u.name+' '+u.email).toLowerCase().indexOf(q)>=0; }));
      }

      async function openUser(u){
        show('convos'); status.textContent=''; status.className='status';
        setCrumbs([{label:'Users', onClick:backToUsers}, {label:u.name}]);
        var box = document.getElementById('convosList');
        box.innerHTML = '<p class="muted">Loading conversations&hellip;</p>';
        var r = await apiGet('/api/kade/admin/logs-convos?userId='+encodeURIComponent(u.id), token);
        if(!r.ok){ box.innerHTML = '<p class="status err">Could not load conversations.</p>'; return; }
        var d = await r.json();
        var convos = d.convos||[];
        if(!convos.length){ box.innerHTML = '<p class="muted">This user has no conversations.</p>'; return; }
        box.innerHTML = '';
        convos.forEach(function(c){
          var b = document.createElement('button');
          b.className = 'logrow';
          b.innerHTML = '<span>'+esc(c.title)+'</span><span class="meta">'+esc(when(c.updatedAt))+'</span>';
          b.setAttribute('aria-label', c.title+', last active '+when(c.updatedAt));
          b.onclick = function(){ openConvo(u, c); };
          box.appendChild(b);
        });
      }

      async function openConvo(u, c){
        show('messages'); status.textContent=''; status.className='status';
        setCrumbs([{label:'Users', onClick:backToUsers}, {label:u.name, onClick:function(){ openUser(u); }}, {label:c.title}]);
        var box = document.getElementById('messagesList');
        box.innerHTML = '<p class="muted">Loading messages&hellip;</p>';
        var r = await apiGet('/api/kade/admin/logs-messages?conversationId='+encodeURIComponent(c.conversationId), token);
        if(!r.ok){ box.innerHTML = '<p class="status err">Could not load messages.</p>'; return; }
        var d = await r.json();
        var msgs = d.messages||[];
        if(!msgs.length){ box.innerHTML = '<p class="muted">No messages in this conversation.</p>'; return; }
        box.innerHTML = '';
        /* Part 126 (Sep 4 2026), her ask: hear these logs the way she hears her
         * own chats. The clip the person heard is not kept anywhere, so each
         * character line is re-made in THE VOICE THAT SEAT HAD CHOSEN for this
         * character (the route resolves it); the person's own lines are read by
         * the browser's plain voice so the two are never confused. "Play from
         * here" walks the rest of the conversation in order. */
        var voice = d.voice || null;
        var player = new Audio();
        var queue = null;
        function stopAll(){ queue = null; try{ player.pause(); }catch(e){} try{ window.speechSynthesis && window.speechSynthesis.cancel(); }catch(e){} }
        function speakUser(text){ return new Promise(function(done){ try { var u = new SpeechSynthesisUtterance(text); u.onend = done; u.onerror = done; window.speechSynthesis.speak(u); } catch(e){ done(); } }); }
        async function speakBot(text){
          if(!voice) return speakUser(text);
          var body = new URLSearchParams(); body.set('input', text); body.set('voice', voice);
          var rr = await fetch('/api/files/speech/tts/manual', { method:'POST', headers:{'Authorization':'Bearer '+token}, body: body });
          if(!rr.ok){ status.hidden=false; status.className='status err'; status.textContent='Could not make the voice for that line.'; return; }
          var blob = await rr.blob();
          return new Promise(function(done){ player.src = URL.createObjectURL(blob); player.onended = done; player.onerror = done; player.play().catch(done); });
        }
        async function playFrom(i){
          stopAll(); var my = {}; queue = my;
          for(var k=i; k<msgs.length; k++){
            if(queue !== my) return;
            var m = msgs[k];
            var el = box.children[k+1]; if(el){ el.classList.add('playing'); el.scrollIntoView({block:'nearest'}); }
            if(m.isUser) await speakUser((m.sender||'User') + ' said: ' + m.text); else await speakBot(m.text);
            if(el) el.classList.remove('playing');
          }
        }
        var bar = document.createElement('p'); bar.className='hint';
        bar.textContent = voice ? ('Character lines play in the voice this person chose for this character (' + voice + '). Their own lines are read by your browser\'s plain voice.') : 'No voice could be resolved for this conversation; lines will be read by your browser\'s plain voice.';
        var stopBtn = document.createElement('button'); stopBtn.className='logrow'; stopBtn.textContent='Stop playing'; stopBtn.onclick = stopAll; stopBtn.style.marginTop='.4rem';
        bar.appendChild(document.createElement('br')); bar.appendChild(stopBtn);
        box.appendChild(bar);
        msgs.forEach(function(m, i){
          var div = document.createElement('div');
          div.className = 'bubble ' + (m.isUser?'user':'bot');
          div.innerHTML = '<span class="who">'+esc(m.isUser?'User':m.sender)+'</span>'+esc(m.text)+'<span class="ts">'+esc(when(m.createdAt))+'</span>';
          var hear = document.createElement('button'); hear.type='button'; hear.className='act quiet'; hear.textContent = m.isUser ? 'Hear it' : 'Hear it in their voice';
          hear.setAttribute('aria-label', (m.isUser?'Hear this message':'Hear this reply in the voice they heard') + ', ' + when(m.createdAt));
          hear.onclick = function(){ stopAll(); var my={}; queue=my; (m.isUser ? speakUser(m.text) : speakBot(m.text)); };
          var from = document.createElement('button'); from.type='button'; from.className='act quiet'; from.textContent='Play from here'; from.onclick = function(){ playFrom(i); };
          var row = document.createElement('div'); row.appendChild(hear); row.appendChild(from);
          div.appendChild(row);
          box.appendChild(div);
        });
      }

      function backToUsers(){ show('users'); setCrumbs([{label:'Users'}]); }

      (async function(){
        token = await getToken();
        if(!token){ status.className='status err'; status.textContent='Please sign in at the chat site first, then reload this page.'; return; }
        var r = await apiGet('/api/kade/admin/logs-users', token);
        if(r.status===401 || r.status===403){ status.className='status err'; status.textContent='This page is for admins only.'; return; }
        if(!r.ok){ status.className='status err'; status.textContent='Could not load the logs right now. Try reloading.'; return; }
        var d = await r.json();
        allUsers = d.users||[];
        status.hidden = true; content.hidden = false;
        setCrumbs([{label:'Users'}]);
        renderUsers(allUsers);
        document.getElementById('search').addEventListener('input', filterUsers);
      })();
    })();
  </script>
</body></html>`;

/* ── THE PARLOR (July 23 2026 night — Kade's RS-Games-style menu room:
 * pick a game, seat characters if you want them, play YOUR OWN moves as
 * buttons, a narrator voice from her clone pool calls the table, table talk
 * on the side, transcript downloads for bragging rights. No LLM anywhere in
 * the mechanics — the engine's legal-move tokens ARE the buttons.) ───── */
const parlorHtml = `<!doctype html><html lang="en"><head><title>The Parlor</title>${SHARED_HEAD}
<style>
  .movegrid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: .55rem; margin-top: .6rem; }
  button.mv, button.game, button.opt {
    font: inherit; text-align: left; background: #fff; color: inherit;
    border: 1px solid #cdd3da; border-radius: 12px; padding: .75rem .9rem; cursor: pointer;
  }
  button.mv { border-width: 2px; border-color: #1f7a49; font-weight: 600; }
  button.mv:focus-visible, button.game:focus-visible, button.opt:focus-visible, .rowbtn:focus-visible { outline: 3px solid #ffbf47; outline-offset: 2px; }
  @media (prefers-color-scheme: dark) {
    button.mv, button.game, button.opt { background: #1e2127; border-color: #3a4150; }
    button.mv { border-color: #2f8f5b; }
  }
  .gamelist { display: grid; gap: .55rem; margin-top: .6rem; }
  button.game .desc { display: block; font-weight: 400; opacity: .8; font-size: .92rem; margin-top: .15rem; }
  .rowbtn { font: inherit; background: #1f7a49; color: #fff; border: 0; border-radius: 10px; padding: .7rem 1.1rem; font-weight: 600; cursor: pointer; margin: .35rem .4rem .35rem 0; }
  .rowbtn.gray { background: #5b6270; }
  .rowbtn.red { background: #a33; }
  label.blk { display: block; margin: .7rem 0 .25rem; font-weight: 600; }
  select, input[type="text"], input[type="number"] { font: inherit; padding: .55rem .6rem; border-radius: 9px; border: 1px solid #cdd3da; background: #fff; color: inherit; max-width: 100%; }
  @media (prefers-color-scheme: dark) { select, input[type="text"], input[type="number"] { background: #1e2127; border-color: #3a4150; } }
  .seatbox { display: grid; gap: .3rem; margin-top: .35rem; max-height: 14rem; overflow: auto; border: 1px solid #cdd3da; border-radius: 10px; padding: .6rem; }
  #tlines { white-space: pre-wrap; }
  #talklog li { margin: .3rem 0; }
</style>
</head>
<body>
  <p><a class="back" href="/c/new" aria-label="Back to chat">&larr; Back to chat</a> &nbsp;&middot;&nbsp; <a class="back" href="#gameroom" id="gr-link">Game Room standings</a> &nbsp;&middot;&nbsp; <a class="back" href="/help/games">How the games work</a></p>
  <h1>The Parlor</h1>
  <div id="status" class="status" role="status" aria-live="polite">Warming up the tables&hellip;</div>

  <section id="menu" hidden>
    <p class="muted">The Parlor is the family game room: twenty-two games you play with real buttons, the house deals and referees, characters can sit in for company, and party tables let your people play their own hands from their own phones. Reverie, the city, lives here too.</p>
    <h2>Step into the city</h2>
    <div class="gamelist" role="list" id="world-list">
      <a class="game" role="listitem" href="/world" id="world-tile" style="display:block;text-decoration:none;color:inherit;box-sizing:border-box">Reverie <span class="desc">A small city that runs all the time: walk it, rent a room, work a shift, cook, fish, bowl, tune in the Band, and run into your family there. Opens in the same tab; Back returns you here.</span></a>
    </div>
    <h2>Deal something new</h2>
    <div id="game-list" class="gamelist" role="list"></div>
    <div class="card" id="lobby-card">
      <h2 style="margin-top:0">Open tables right now</h2>
      <p class="muted" id="lobby-note" role="status" aria-live="polite">Reading the lobby&hellip;</p>
      <div id="lobby-list" class="gamelist" role="list"></div>
      <p><button type="button" class="rowbtn gray" id="lobby-refresh">Check the lobby again</button></p>
    </div>
    <div id="resume-card" class="card" hidden>
      <h2 style="margin-top:0">Your open tables</h2>
      <div id="resume-list" class="gamelist"></div>
    </div>
    <div class="card">
      <h2 style="margin-top:0">Join with a code</h2>
      <p class="muted">A host can keep a table off the lobby &mdash; then you sit down with the 4-character code they read you.</p>
      <label class="blk" for="join-code">The code from your host</label>
      <input type="text" id="join-code" autocapitalize="characters" maxlength="8" style="text-transform:uppercase">
      <p><button type="button" class="rowbtn" id="join-btn">Take a seat</button></p>
    </div>
    <div class="card">
      <h2 style="margin-top:0">The Game Room</h2>
      <p class="muted">Family bragging rights, straight from the referee &mdash; standings, highlights, latest results, and your chip bank. It lives here in the Parlor now.</p>
      <p><button type="button" class="rowbtn" id="gr-open">See the standings</button></p>
    </div>
  </section>

  <section id="gameroom" hidden>
    <style>
      .crown { font-size: .8rem; font-weight: 700; padding: .1rem .55rem; border-radius: 999px; background: #fdf1d7; color: #8a6100; margin-left: .4rem; }
      @media (prefers-color-scheme: dark) { .crown { background: #5c4300; color: #ffe9b3; } }
      li.result { margin: .3rem 0; }
    </style>
    <h2 id="gr-h" tabindex="-1" style="margin-top:0">The Game Room</h2>
    <p class="muted">Every finished game counts &mdash; walking away from a table never does.</p>
    <p><button type="button" class="rowbtn gray" id="gr-back">Back to the menu</button></p>
    <div id="gr-status" class="status" role="status" aria-live="polite">Loading the standings&hellip;</div>
    <section class="card" aria-labelledby="mine-h" id="mine-card" hidden>
      <h3 id="mine-h" style="margin-top:0">Your side of the table</h3>
      <p id="mine-chips"></p>
      <ul id="mine-tables" style="list-style:none; padding:0; margin:0"></ul>
    </section>
    <main id="gr-content" hidden>
      <section class="card" aria-labelledby="standings-h">
        <h3 id="standings-h" style="margin-top:0">Family standings</h3>
        <p id="standings-summary"></p>
        <table id="standings">
          <caption class="muted" style="text-align:left; caption-side:top">All games combined, most wins first. Chips are fake chips &mdash; never real money.</caption>
          <thead><tr><th scope="col">Player</th><th scope="col" class="num">Wins</th><th scope="col" class="num">Losses</th><th scope="col" class="num">Draws</th><th scope="col" class="num">Played</th><th scope="col" class="num">Blackjack chips</th></tr></thead>
          <tbody></tbody>
        </table>
      </section>
      <section class="card" aria-labelledby="dailyword-h" id="dailyword-card" hidden>
        <h3 id="dailyword-h" style="margin-top:0">Daily Word streaks</h3>
        <p class="muted" style="margin:.1rem 0 .4rem">One secret five-letter word a day, same word for everybody. Say &ldquo;play daily word&rdquo; to any character.</p>
        <table id="dailyword">
          <thead><tr><th scope="col">Player</th><th scope="col" class="num">Streak</th><th scope="col" class="num">Best</th><th scope="col" class="num">Solved</th><th scope="col" class="num">Played</th><th scope="col">Today</th></tr></thead>
          <tbody></tbody>
        </table>
      </section>
      <section class="card" aria-labelledby="highlights-h" id="highlights-card" hidden>
        <h3 id="highlights-h" style="margin-top:0">Highlights</h3>
        <dl class="kv" id="highlights"></dl>
      </section>
      <div id="pergame"></div>
      <section class="card" aria-labelledby="recent-h" id="recent-card" hidden>
        <h3 id="recent-h" style="margin-top:0">Latest results</h3>
        <ul id="recent" style="list-style:none; padding:0; margin:0"></ul>
      </section>
    </main>
  </section>

  <section id="setup" hidden>
    <h2 id="setup-title">Set the table</h2>
    <form id="setup-form">
      <div id="opt-opponents-wrap" hidden><label class="blk" for="opt-opponents">House players (no personality, quick moves)</label><select id="opt-opponents"></select></div>
      <div id="opt-seats-wrap" hidden>
        <label class="blk" id="seats-label">Seat characters (their real personalities play &mdash; up to 3)</label>
        <input type="text" id="seat-filter" aria-label="Filter the character list" placeholder="Type to filter characters&hellip;">
        <div class="seatbox" id="seat-list" role="group" aria-labelledby="seats-label"></div>
      </div>
      <div id="opt-party-wrap" hidden>
        <label class="blk" for="opt-party">Open seats for friends (they join with a code)</label>
        <select id="opt-party"><option value="0" selected>None — just my table</option><option value="1">1 friend</option><option value="2">2 friends</option><option value="3">3 friends</option></select>
        <label class="blk" id="opt-private-wrap" hidden><input type="checkbox" id="opt-private"> Keep it off the lobby (friends need the code from me)</label>
      </div>
      <div id="opt-rounds-wrap" hidden><label class="blk" for="opt-rounds">Length</label><select id="opt-rounds"></select></div>
      <div id="opt-difficulty-wrap" hidden><label class="blk" for="opt-difficulty">Difficulty</label><select id="opt-difficulty"></select></div>
      <div id="opt-category-wrap" hidden><label class="blk" for="opt-category">Topic</label><select id="opt-category"></select></div>
      <div id="opt-bet-wrap" hidden><label class="blk" for="opt-bet">Chip bet</label><input type="number" id="opt-bet" min="1" max="500" value="10"></div>
      <div id="opt-clean-wrap" hidden><label class="blk"><input type="checkbox" id="opt-clean"> Family-clean deck</label></div>

      <label class="blk" for="opt-narrator">Narrator &mdash; the house voice</label>
      <select id="opt-narrator">
        <optgroup label="Kade's voices">
          <option value="Voice 466" selected>Kade Candid</option>
          <option value="Voice 464">Kade conversational</option>
          <option value="Voice 327">Kade calm and casual</option>
          <option value="Voice 424">Kade's child impression</option>
        </optgroup>
        <optgroup label="Miss A's voices">
          <option value="Voice 385">Miss A Irish</option>
          <option value="Voice 391">Miss A animated</option>
          <option value="Voice 393">Miss A pro reading</option>
          <option value="Voice 463">Miss A casual</option>
        </optgroup>
        <option value="__custom">Another voice by number&hellip;</option>
      </select>
      <div id="opt-narrator-custom-wrap" hidden><label class="blk" for="opt-narrator-custom">Voice label (like &ldquo;Voice 52&rdquo;)</label><input type="text" id="opt-narrator-custom"></div>
      <label class="blk" for="opt-narrate-mode">Narrator speaks</label>
      <select id="opt-narrate-mode">
        <option value="events" selected>Game events (dealing, plays, wins)</option>
        <option value="everything">Everything (events + character chatter)</option>
        <option value="off">Nothing &mdash; my screen reader has it</option>
      </select>

      <p><button type="submit" class="rowbtn">Deal the table</button>
      <button type="button" class="rowbtn gray" id="setup-back">Back to the menu</button></p>
    </form>
  </section>

  <section id="table" hidden>
    <h2 id="ttitle"></h2>
    <div id="tstatus" class="status" role="status" aria-live="polite" tabindex="-1"></div>
    <div id="tsay" role="status" aria-live="polite" style="position:absolute;left:-9999px;width:1px;height:1px;overflow:hidden"></div>
    <div class="card"><h3 style="margin-top:0">The table</h3><div id="tlines"></div></div>
    <div id="moves-card" class="card"><h3 style="margin-top:0" id="moves-h" tabindex="-1">Your moves</h3><div id="tmoves" class="movegrid" role="group" aria-labelledby="moves-h"></div></div>
    <div class="card" id="talk-card" hidden>
      <h3 style="margin-top:0">Table talk</h3>
      <ul id="talklog" style="list-style:none; padding:0; margin:0 0 .5rem"></ul>
      <label class="blk" for="talk-input" id="talk-label">Say something to the table</label>
      <input type="text" id="talk-input" maxlength="280" style="width:100%">
      <p><button type="button" class="rowbtn" id="talk-send">Say it</button></p>
    </div>
    <p>
      <button type="button" class="rowbtn gray" id="btn-reread">Read the table again</button>
      <button type="button" class="rowbtn gray" id="btn-log">Download the transcript</button>
      <button type="button" class="rowbtn red" id="btn-quit">Quit this table</button>
      <button type="button" class="rowbtn gray" id="btn-menu">Back to the menu</button>
    </p>
  </section>

  <footer class="muted">Same tables as chat and the phone line &mdash; deal here, say &ldquo;deal me in&rdquo; to any character later, and it picks right up. &mdash; Kade-AI</footer>

  <script>
    (async function(){
      const $ = (id) => document.getElementById(id);
      const status = $('status');
      let token = null; try { token = await getToken(); } catch(e) {}
      if(!token){ status.className='status err'; status.textContent='Please sign in at the chat site first, then reload this page.'; return; }

      let games = [];
      let roster = null;
      let current = null;   // chosen game meta (menu -> setup)
      let table = null;     // live table payload
      let narrator = { voice: 'Voice 466', mode: 'events' };

      /* ── speech: one queue, one audio element, her clone on the mic ── */
      const speaker = new Audio();
      let speechQueue = []; let speaking = false;
      /* Safari plays an <audio> only after it has played inside a tap, click or key press, and narrator
       * clips arrive after a fetch. So the first gesture on the page plays a twentieth of a second of
       * silence on this element. Screen readers press buttons with a bare click, so click is listed. */
      const SILENCE = 'data:audio/wav;base64,UklGRkYDAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YSID' + 'A'.repeat(1072);
      const GESTURES = ['pointerdown', 'keydown', 'click'];
      let speakerLocked = false; let blockedTold = false;
      function armSpeaker(){ GESTURES.forEach(function(g){ document.addEventListener(g, unlockSpeaker, true); }); }
      function disarmSpeaker(){ GESTURES.forEach(function(g){ document.removeEventListener(g, unlockSpeaker, true); }); }
      function unlockSpeaker(){
        if(speaking) return;   // a clip is loading or playing: leave the element alone and stay armed
        disarmSpeaker(); speakerLocked = false;
        speaker.onended = null; speaker.onerror = null;
        try{ speaker.src = SILENCE; const pr = speaker.play(); if(pr && pr.catch) pr.catch(function(){}); }catch(e){}
      }
      armSpeaker();
      /* Whatever the narrator voice does not say (or could not say) goes to the hidden live region,
       * so the screen reader says it and the table is never silent. */
      function sayAside(text){ const el = $('tsay'); if(el && text) el.textContent = text; }
      function tell(text){ $('tstatus').textContent = text; if(narrator.mode !== 'off') sayAside(text); }
      function speak(text){
        if(narrator.mode === 'off' || !text) return;
        speechQueue.push(text);
        if(!speaking) nextSpeech();
      }
      async function nextSpeech(){
        const text = speechQueue.shift();
        if(text == null){ speaking = false; return; }
        if(speakerLocked){
          // The browser is refusing the voice: no paid clip for nothing, the screen reader gets the words.
          sayAside([text].concat(speechQueue.splice(0)).join(' '));
          speaking = false; return;
        }
        speaking = true;
        try{
          const r = await fetch('/api/files/speech/tts/manual', { method:'POST', headers:{ 'Authorization':'Bearer '+token, 'Content-Type':'application/json' }, body: JSON.stringify({ input: text, voice: narrator.voice }) });
          if(!r.ok) throw new Error('tts '+r.status);
          const blob = await r.blob();
          speaker.src = URL.createObjectURL(blob);
          speaker.onended = () => { URL.revokeObjectURL(speaker.src); nextSpeech(); };
          speaker.onerror = () => { nextSpeech(); };
          await speaker.play();
          disarmSpeaker();
        }catch(e){
          const name = e && e.name;
          if(name === 'NotAllowedError'){
            speakerLocked = true; armSpeaker();
            if(!blockedTold){
              blockedTold = true;
              status.textContent = 'This browser blocked the narrator voice. Press any key or tap once and it will speak again. Until then your screen reader reads the table.';
            }
            speechQueue.unshift(text);   // said in one piece with whatever else is waiting
          } else if(name !== 'AbortError') sayAside(text);
          nextSpeech();
        }
      }
      function stopSpeech(){ speechQueue = []; try{ speaker.pause(); }catch(e){} speaking = false; }

      /* ── table sounds: the same clips the chat plays ── */
      function playCues(cues){
        (cues||[]).slice(0,6).forEach(function(c, i){
          setTimeout(function(){ try{ new Audio('/assets/sounds/'+c+'.mp3').play().catch(function(){}); }catch(e){} }, i*350);
        });
      }

      async function api(method, path, body){
        const r = await fetch(path, { method: method, headers: { 'Authorization':'Bearer '+token, 'Content-Type':'application/json' }, body: body ? JSON.stringify(body) : undefined });
        const j = await r.json().catch(function(){ return {}; });
        if(!r.ok){ throw new Error(j.error || ('HTTP '+r.status)); }
        return j;
      }

      let lobbyTimer = null;
      function show(section){
        ['menu','setup','table'].forEach(function(id){ $(id).hidden = (id !== section); });
        if(section !== 'menu' && lobbyTimer){ clearInterval(lobbyTimer); lobbyTimer = null; }
      }
      function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

      /* ── MENU ── */
      async function loadMenu(){
        show('menu'); stopSpeech();
        status.textContent = 'Pick a game from the menu below.';
        try{
          const mt = await api('GET', '/api/kade/my-tables');
          const open = (mt.active||[]);
          $('resume-card').hidden = open.length === 0;
          $('resume-list').innerHTML = open.map(function(t){
            return '<button type="button" class="game" data-resume="'+esc(t.gameId)+'">Resume '+esc(t.name)+' <span class="desc">table '+esc(t.gameId)+' &middot; '+t.turns+' turns in</span></button>';
          }).join('');
        }catch(e){}
        if(!games.length){
          const g = await api('GET', '/api/kade/parlor/games');
          games = g.games || [];
        }
        $('game-list').innerHTML = games.map(function(g){
          return '<button type="button" class="game" role="listitem" data-game="'+esc(g.key)+'">'+esc(g.name)+' <span class="desc">'+esc(g.blurb)+' ('+esc(g.players)+' player'+(g.players==='1'?'':'s')+(g.seatAware?' &middot; characters can sit in':'')+')</span></button>';
        }).join('');
        await loadLobby();
        if(!lobbyTimer) lobbyTimer = setInterval(loadLobby, 30000);
      }

      /* ── THE LOBBY (Part 179): who is hosting what, with a free seat ── */
      let lobbyKey = '';
      async function loadLobby(ev){
        if($('menu').hidden) return;
        const asked = !!(ev && ev.type);   // the Check the lobby again button always redraws
        try{
          const l = await api('GET', '/api/kade/parlor/lobby');
          if($('menu').hidden) return;
          const tables = l.tables || [];
          /* The 30 second refresh used to rebuild the list even when nothing changed, which destroyed
           * the Sit at button a screen reader was resting on. Redraw only on a real change, and put
           * focus back on the same table. */
          const key = JSON.stringify([l.spoken || '', tables.map(function(t){ return [t.code, t.seatsOpen, t.mine, t.name, t.host]; })]);
          if(!asked && key === lobbyKey) return;
          lobbyKey = key;
          const at = document.activeElement;
          const held = at && at.getAttribute ? at.getAttribute('data-join') : null;
          $('lobby-note').textContent = tables.length
            ? (l.spoken || '')
            : 'Nobody has a table open right now. Deal a game with open seats for friends and it shows up here for the whole family.';
          $('lobby-list').innerHTML = tables.map(function(t){
            const who = t.mine ? 'Your ' : 'Sit at '+esc(t.host)+"'s ";
            return '<button type="button" class="game" role="listitem" data-join="'+esc(t.code)+'">'+who+esc(t.name)+' table <span class="desc">'+t.seatsOpen+' seat'+(t.seatsOpen===1?'':'s')+' open &middot; code '+esc(t.code)+(t.mine?' &middot; this one is yours':'')+'</span></button>';
          }).join('');
          if(held){
            const again = Array.prototype.find.call($('lobby-list').querySelectorAll('button[data-join]'), function(b){ return b.getAttribute('data-join') === held; });
            (again || $('lobby-list').querySelector('button') || $('lobby-refresh')).focus({ preventScroll: true });
          }
        }catch(e){ lobbyKey = ''; $('lobby-note').textContent = 'Could not read the lobby right now.'; }
      }
      $('lobby-refresh').addEventListener('click', loadLobby);
      $('lobby-list').addEventListener('click', async function(ev){
        const b = ev.target.closest('button[data-join]'); if(!b) return;
        try{
          const p = await api('POST', '/api/kade/parlor/join', { code: b.getAttribute('data-join') });
          openTable(p, false);
        }catch(e){ status.className='status err'; status.textContent = e.message; }
      });

      $('game-list').addEventListener('click', function(ev){
        const b = ev.target.closest('button[data-game]'); if(!b) return;
        current = games.find(function(g){ return g.key === b.getAttribute('data-game'); });
        openSetup();
      });
      $('resume-list').addEventListener('click', async function(ev){
        const b = ev.target.closest('button[data-resume]'); if(!b) return;
        try{
          const p = await api('GET', '/api/kade/parlor/state/'+b.getAttribute('data-resume'));
          openTable(p, true);
        }catch(e){ status.className='status err'; status.textContent = e.message; }
      });

      /* ── SETUP ── */
      function fillRange(sel, spec, labelFor){
        sel.innerHTML='';
        for(let v=spec[0]; v<=spec[1]; v++){
          const o=document.createElement('option'); o.value=String(v); o.textContent=labelFor?labelFor(v):String(v);
          if(v===spec[2]) o.selected=true; sel.appendChild(o);
        }
      }
      async function openSetup(){
        show('setup');
        $('setup-title').textContent = 'Set the table — '+current.name;
        status.textContent = current.name+': '+current.blurb;
        const o = current.options || {};
        $('opt-opponents-wrap').hidden = !o.opponents;
        if(o.opponents) fillRange($('opt-opponents'), o.opponents, function(v){ return v===0?'Just me':String(v); });
        $('opt-rounds-wrap').hidden = !o.rounds;
        if(o.rounds) fillRange($('opt-rounds'), o.rounds);
        $('opt-difficulty-wrap').hidden = !o.difficulty;
        if(o.difficulty){ $('opt-difficulty').innerHTML='<option value="">Mixed</option>'+o.difficulty.map(function(d){ return '<option>'+d+'</option>'; }).join(''); }
        $('opt-category-wrap').hidden = !o.category;
        if(o.category){ $('opt-category').innerHTML='<option value="">Any topic</option>'+o.category.map(function(c){ return '<option value="'+c+'">'+c.replace(/_/g,' ')+'</option>'; }).join(''); }
        $('opt-bet-wrap').hidden = !o.bet;
        $('opt-clean-wrap').hidden = !o.clean;
        $('opt-seats-wrap').hidden = !current.seatAware;
        $('opt-party-wrap').hidden = !current.seatAware;
        $('opt-party').value = '0';
        $('opt-private-wrap').hidden = true;
        $('opt-private').checked = false;
        if(current.seatAware && !roster){
          try{
            const r = await api('GET', '/api/kade/room/agents');
            roster = r.agents || [];
          }catch(e){ roster = []; }
        }
        if(current.seatAware) renderSeats('');
      }
      function renderSeats(filter){
        const f = filter.toLowerCase();
        $('seat-list').innerHTML = (roster||[]).filter(function(a){ return !f || a.name.toLowerCase().includes(f); }).slice(0, 60).map(function(a){
          return '<label><input type="checkbox" name="seat" value="'+esc(a.name)+'"> '+esc(a.name)+'</label>';
        }).join('') || '<p class="muted">No characters matched.</p>';
      }
      $('seat-filter').addEventListener('input', function(){
        const checked = Array.from(document.querySelectorAll('input[name="seat"]:checked')).map(function(c){ return c.value; });
        renderSeats($('seat-filter').value);
        checked.forEach(function(v){ const c = document.querySelector('input[name="seat"][value="'+CSS.escape(v)+'"]'); if(c) c.checked = true; });
      });
      $('opt-narrator').addEventListener('change', function(){
        $('opt-narrator-custom-wrap').hidden = $('opt-narrator').value !== '__custom';
      });
      $('opt-party').addEventListener('change', function(){
        $('opt-private-wrap').hidden = !((parseInt($('opt-party').value, 10) || 0) > 0);
      });
      $('setup-back').addEventListener('click', loadMenu);

      $('setup-form').addEventListener('submit', async function(ev){
        ev.preventDefault();
        narrator.voice = $('opt-narrator').value === '__custom' ? ($('opt-narrator-custom').value.trim() || 'Voice 466') : $('opt-narrator').value;
        narrator.mode = $('opt-narrate-mode').value;
        const seats = Array.from(document.querySelectorAll('input[name="seat"]:checked')).slice(0,3).map(function(c){ return c.value; });
        const body = { game: current.key };
        if(!$('opt-party-wrap').hidden){
          const po = parseInt($('opt-party').value, 10) || 0;
          if(po > 0){
            body.party_open_seats = po;
            if($('opt-private').checked) body.private = true;
          }
        }
        if(seats.length && current.seatAware) body.agent_seats = seats;
        else if(!$('opt-opponents-wrap').hidden) body.opponents = parseInt($('opt-opponents').value, 10);
        if(!$('opt-rounds-wrap').hidden) body.rounds = parseInt($('opt-rounds').value, 10);
        if(!$('opt-difficulty-wrap').hidden && $('opt-difficulty').value) body.difficulty = $('opt-difficulty').value;
        if(!$('opt-category-wrap').hidden && $('opt-category').value) body.category = $('opt-category').value;
        if(!$('opt-bet-wrap').hidden) body.bet = parseInt($('opt-bet').value, 10) || 10;
        if(!$('opt-clean-wrap').hidden) body.clean = $('opt-clean').checked;
        status.textContent = 'Dealing…';
        try{
          const p = await api('POST', '/api/kade/parlor/new', body);
          speak('New table. '+current.name+'.');
          openTable(p, false);
        }catch(e){ status.className='status err'; status.textContent = e.message; }
      });

      /* ── PARTY (phase 2): join, poll, your-turn gating ── */
      let partyTimer = null;
      let historyCursor = 0;
      $('join-btn').addEventListener('click', async function(){
        const code = $('join-code').value.trim().toUpperCase();
        if(!code) return;
        try{
          const p = await api('POST', '/api/kade/parlor/join', { code: code });
          $('join-code').value = '';
          openTable(p, false);
        }catch(e){ status.className='status err'; status.textContent = e.message; }
      });
      function startPartyPolling(){
        stopPartyPolling();
        partyTimer = setInterval(async function(){
          if(!table || !table.party) return;
          try{
            const p = await api('GET', '/api/kade/parlor/party-state/'+table.gameId+'?since='+historyCursor);
            const fresh = (p.log || []).length > 0;
            historyCursor = p.historyCursor || historyCursor;
            if(fresh || p.yourTurn !== table.yourTurn || p.over !== table.over){
              renderTable(p, fresh ? null : [''], false);
            } else {
              table = p;
            }
          }catch(e){}
        }, 2500);
      }
      function stopPartyPolling(){ if(partyTimer){ clearInterval(partyTimer); partyTimer = null; } }

      /* ── TABLE ── */
      function narrate(logLines){
        if(narrator.mode === 'off') return;
        (logLines||[]).forEach(function(l){
          const isChatter = / says: /.test(l);
          if(isChatter && narrator.mode !== 'everything') return;
          speak(l.replace(/ says: /, ' says, '));
        });
      }
      function openTable(p, resumed){
        table = p; show('table');
        // The narrator voice says each event, so the visible status line stops being a live region
        // (it would say the event a second time). What the voice skips goes to #tsay instead.
        $('tstatus').setAttribute('aria-live', narrator.mode === 'off' ? 'polite' : 'off');
        historyCursor = p.historyCursor || p.historyCount || 0;
        $('ttitle').textContent = p.name + ' — table ' + p.gameId + (p.party && p.code ? ' — join code ' + p.code : '');
        $('talk-card').hidden = !((p.seatAgents && p.seatAgents.length) || (p.party && p.seatKinds && Object.values(p.seatKinds).indexOf('agent') !== -1));
        renderTable(p, resumed ? ['Back at the table.'] : null, true);
        if(p.party && p.code) speak('Your join code is ' + p.code.split('').join(' ') + '.');
        if(resumed) speak('Back at your '+p.name+' table.');
        if(p.party) startPartyPolling(); else stopPartyPolling();
      }
      /* userAction: the person just did this (opened the table, made a move). Only then may focus
       * move. A poll that finds another player's move never pulls focus out of the talk box; if focus
       * was on a move button, it goes back to the same move after the buttons are rebuilt. */
      function renderTable(p, extraStatus, userAction){
        table = p;
        const at = document.activeElement;
        const heldMove = at && at.getAttribute && $('tmoves').contains(at) ? (at.getAttribute('data-move') || '') : null;
        $('tlines').textContent = (p.lines||[]).join('\\n');
        const over = p.over;
        $('moves-h').textContent = over ? 'This table is finished' : (p.party ? (p.yourTurn ? 'Your moves' : 'Waiting on ' + (p.turnName || p.names[p.turnSeat] || 'the table')) : (p.turnSeat === 0 ? 'Your moves' : 'Waiting on ' + (p.names[p.turnSeat]||'the table')));
        $('tmoves').innerHTML = over
          ? '<button type="button" class="mv" id="btn-rematch">Deal a rematch</button>'
          : (p.legal||[]).map(function(m){ return '<button type="button" class="mv" data-move="'+esc(m.token)+'">'+esc(m.label)+'</button>'; }).join('') || '<p class="muted">No moves for you right now.</p>';
        const news = (extraStatus || p.log || []).join(' ');
        const statusText = news || (over ? 'Game over.' : 'Your table is ready.');
        $('tstatus').textContent = statusText;
        if(narrator.mode !== 'off'){
          // Same test as narrate(): chatter is not voiced in events mode, and a bare status has no log line.
          const lines = p.log || [];
          sayAside(lines.length
            ? lines.filter(function(l){ return narrator.mode !== 'everything' && / says: /.test(l); }).join(' ')
            : (news ? '' : statusText));
        }
        playCues(p.sounds);
        narrate(p.log);
        if(userAction){
          (narrator.mode === 'off' ? $('tstatus') : $('moves-h')).focus({ preventScroll: false });
        } else if(heldMove !== null){
          const same = Array.prototype.find.call($('tmoves').querySelectorAll('button'), function(b){ return (b.getAttribute('data-move') || '') === heldMove; });
          (same || $('tmoves').querySelector('button') || $('moves-h')).focus({ preventScroll: true });
        }
      }
      $('tmoves').addEventListener('click', async function(ev){
        const r = ev.target.closest('#btn-rematch');
        if(r){ openSetup(); return; }
        const b = ev.target.closest('button[data-move]'); if(!b || !table) return;
        try{
          const path = table.party ? '/api/kade/parlor/party-move/' : '/api/kade/parlor/move/';
          const p = await api('POST', path+table.gameId, { move: b.getAttribute('data-move') });
          if(p.historyCursor) historyCursor = p.historyCursor;
          renderTable(p, null, true);
        }catch(e){
          $('tstatus').textContent = e.message; speak(e.message);
          try{ const p = await api('GET', '/api/kade/parlor/state/'+table.gameId); renderTable(p, [e.message], true); }catch(e2){}
        }
      });
      $('btn-reread').addEventListener('click', function(){
        if(!table) return;
        $('tstatus').textContent = 'Reading the table.';
        speak((table.lines||[]).join(' '));
      });
      $('btn-log').addEventListener('click', async function(){
        if(!table) return;
        try{
          const r = await fetch('/api/kade/parlor/log/'+table.gameId, { headers:{ 'Authorization':'Bearer '+token } });
          const blob = await r.blob();
          const a = document.createElement('a');
          a.href = URL.createObjectURL(blob);
          a.download = 'kade-parlor-'+table.gameKey+'-'+table.gameId+'.txt';
          document.body.appendChild(a); a.click(); a.remove();
          tell('Transcript downloaded.');
        }catch(e){ tell('Could not download the transcript.'); }
      });
      $('btn-quit').addEventListener('click', async function(){
        if(!table) return;
        if(!confirm('Close this table for good?')) return;
        try{ await api('POST', '/api/kade/parlor/quit/'+table.gameId); }catch(e){}
        loadMenu();
      });
      $('btn-menu').addEventListener('click', function(){ stopPartyPolling(); loadMenu(); });
      $('talk-send').addEventListener('click', sendTalk);
      $('talk-input').addEventListener('keydown', function(ev){ if(ev.key === 'Enter'){ ev.preventDefault(); sendTalk(); } });
      async function sendTalk(){
        const text = $('talk-input').value.trim(); if(!text || !table) return;
        $('talk-input').value = '';
        const li = document.createElement('li'); li.textContent = 'You: '+text; $('talklog').appendChild(li);
        try{
          const r = await api('POST', '/api/kade/parlor/talk/'+table.gameId, { text: text });
          const li2 = document.createElement('li'); li2.textContent = r.name+': '+r.line; $('talklog').appendChild(li2);
          if(narrator.mode === 'everything') speak(r.name+' says, '+r.line);
        }catch(e){
          const li3 = document.createElement('li'); li3.textContent = '(no reply — '+e.message+')'; $('talklog').appendChild(li3);
        }
      }

      /* ── The Game Room, folded into the Parlor (July 24 2026, her call:
         "the game room seems redundant with the parlor... combining them.") ── */
      var grLoaded = false;
      function grEl(id){ return document.getElementById(id); }
      function grShow(){
        grEl('menu').hidden = true; grEl('setup').hidden = true; grEl('table').hidden = true;
        grEl('gameroom').hidden = false;
        if(!grLoaded){ grLoaded = true; loadGameRoom(); }
        try{ grEl('gr-h').focus(); }catch(e){}
      }
      function grBack(){
        grEl('gameroom').hidden = true; grEl('menu').hidden = false;
        try{ grEl('gr-open').focus(); }catch(e){}
      }
      async function loadGameRoom(){
        var st = grEl('gr-status');
        try {
          const mt = await apiGet('/api/kade/my-tables', token);
          if (mt.ok) {
            const m = await mt.json();
            const esc0 = function(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
            grEl('mine-chips').innerHTML =
              'Chip bank: <strong>' + num(m.chips) + '</strong> fake chips (never real money)' +
              (m.lifetimeWon || m.lifetimeLost ? ' — lifetime ' + num(m.lifetimeWon) + ' won, ' + num(m.lifetimeLost) + ' lost.' : '.');
            grEl('mine-tables').innerHTML = (m.active || []).map(function(t){
              return '<li class="result">Table ' + esc0(t.gameId) + ' — ' + esc0(t.name) + ', ' + num(t.turns) + ' turns in. It is on the menu under Your open tables.</li>';
            }).join('') || '<li class="result muted">No tables in play right now.</li>';
            grEl('mine-card').hidden = false;
          }
        } catch(e) {}
        var r; try { r = await apiGet('/api/kade/game-leaderboard', token); } catch(e) { r = null; }
        if(!r || !r.ok){
          st.className = 'status err';
          st.textContent = 'Could not load the standings right now. Try again in a moment.';
          return;
        }
        const d = await r.json();
        function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
        function when(iso){
          try { return new Date(iso).toLocaleString('en-US', { month:'long', day:'numeric' }); }
          catch(e){ return ''; }
        }
        if(!d.finished){
          st.textContent = 'No finished games yet — the board is wide open. Deal something and claim the first win!';
          return;
        }
        st.textContent = d.finished + ' finished game' + (d.finished===1?'':'s') + ' on the books' +
          (d.activeTables ? ', ' + d.activeTables + ' table' + (d.activeTables===1?'':'s') + ' still in play.' : '.');
        const champ = d.players[0];
        grEl('standings-summary').innerHTML = champ && champ.wins > 0
          ? '<strong>' + esc(champ.by) + '</strong> leads the family with ' + champ.wins + ' win' + (champ.wins===1?'':'s') + ' across ' + champ.played + ' game' + (champ.played===1?'':'s') + '.'
          : 'Nobody has a win on the books yet — first one to finish a game takes the lead.';
        document.querySelector('#standings tbody').innerHTML = d.players.map(function(p, i){
          return '<tr><th scope="row">' + esc(p.by) + (i===0 && p.wins>0 ? ' <span class="crown">Champ</span>' : '') + '</th>' +
            '<td class="num">' + num(p.wins) + '</td><td class="num">' + num(p.losses) + '</td><td class="num">' + num(p.draws) + '</td>' +
            '<td class="num">' + num(p.played) + '</td><td class="num">' + (p.chips>0?'+':'') + num(p.chips) + '</td></tr>';
        }).join('');
        if(d.dailyWord && d.dailyWord.length){
          document.querySelector('#dailyword tbody').innerHTML = d.dailyWord.map(function(w){
            return '<tr><th scope="row">' + esc(w.by) + (w.streak>0 && w.streak>=(d.dailyWord[0].streak||0) && w.streak>0 ? ' <span class="crown">Hot</span>' : '') + '</th>' +
              '<td class="num">' + num(w.streak) + '</td><td class="num">' + num(w.best) + '</td>' +
              '<td class="num">' + num(w.wins) + '</td><td class="num">' + num(w.played) + '</td>' +
              '<td>' + (w.playedToday ? 'Played' : 'Not yet') + '</td></tr>';
          }).join('');
          grEl('dailyword-card').hidden = false;
        }
        const hl = [];
        if(d.highlights && d.highlights.biggestBlackjack){
          const b = d.highlights.biggestBlackjack;
          hl.push('<dt>Biggest Blackjack win</dt><dd>' + esc(b.by) + ' — ' + num(b.chips) + ' chips (' + when(b.when) + ')</dd>');
        }
        if(d.highlights && d.highlights.bestTrivia){
          const t = d.highlights.bestTrivia;
          hl.push('<dt>Best Trivia Night score</dt><dd>' + esc(t.by) + ' — ' + t.score + ' of ' + t.total + ' (' + when(t.when) + ')</dd>');
        }
        if(hl.length){
          grEl('highlights').innerHTML = hl.join('');
          grEl('highlights-card').hidden = false;
        }
        grEl('pergame').innerHTML = (d.games || []).map(function(g){
          const leader = g.rows[0];
          return '<section class="card" aria-labelledby="pg-h-' + esc(g.id || g.name).replace(/[^a-zA-Z0-9_-]/g,'') + '">' +
            '<h3 id="pg-h-' + esc(g.id || g.name).replace(/[^a-zA-Z0-9_-]/g,'') + '" style="margin:0 0 .25rem; font-size:1.05rem">' + esc(g.name) + '</h3>' +
            '<p class="muted" style="margin:.1rem 0 .4rem">' + num(g.played) + ' game' + (g.played===1?'':'s') + ' played' +
            (leader && leader.w>0 ? ' &middot; ' + esc(leader.by) + ' leads with ' + leader.w + ' win' + (leader.w===1?'':'s') : '') + '.</p>' +
            '<table><thead><tr><th scope="col">Player</th><th scope="col" class="num">Wins</th><th scope="col" class="num">Losses</th><th scope="col" class="num">Draws</th><th scope="col" class="num">Played</th></tr></thead><tbody>' +
            g.rows.map(function(rw){
              return '<tr><th scope="row">' + esc(rw.by) + '</th><td class="num">' + num(rw.w) + '</td><td class="num">' + num(rw.l) + '</td><td class="num">' + num(rw.d) + '</td><td class="num">' + num(rw.p) + '</td></tr>';
            }).join('') + '</tbody></table></section>';
        }).join('');
        if(d.recent && d.recent.length){
          grEl('recent').innerHTML = d.recent.map(function(x){
            const verb = x.outcome === 'won' ? 'won at' : x.outcome === 'lost' ? 'lost at' : 'drew at';
            return '<li class="result">' + esc(x.by) + ' ' + verb + ' ' + esc(x.game) +
              (x.detail ? ' — ' + esc(x.detail) : '') + ' <span class="muted">(' + when(x.when) + ')</span></li>';
          }).join('');
          grEl('recent-card').hidden = false;
        }
        grEl('gr-content').hidden = false;
      }
      grEl('gr-open').addEventListener('click', grShow);
      grEl('gr-back').addEventListener('click', grBack);
      grEl('gr-link').addEventListener('click', function(ev){ ev.preventDefault(); grShow(); });
      if((location.hash || '') === '#gameroom'){ setTimeout(grShow, 400); }

      await loadMenu();
      status.className = 'status';
    })();
  </script>
</body></html>`;

/* KADE Aug 7 2026 — THE DIARY PAGE (Living Diary Phase 4, her word same day).
 * The browsable surface over /api/diary: her day-to-day entries grouped by
 * date, newest first, each showing which companion holds it; forget any entry;
 * add a line by hand (manual adds are shared — written in HER diary, not told
 * to one character, so any companion may recall them; the page says so).
 * Screen-reader-first per the house standard: one polite live region carries
 * every state change, headings are the calendar, focus returns to the list
 * heading after a forget so VoiceOver never lands in a void. Static HTML,
 * client-side token via /api/auth/refresh — the exact pronunciation-dictionary
 * pattern. */
const diaryHtml = `<!doctype html><html lang="en"><head><title>Your Logbook — Kade-AI</title>${SHARED_HEAD}
<style>
  .entry-row { display:flex; justify-content:space-between; align-items:flex-start; gap:1rem; padding:.7rem 0; border-bottom:1px solid #e3e6ea; }
  .entry-row:last-child { border-bottom:0; }
  @media (prefers-color-scheme: dark){ .entry-row{ border-color:#2c2f37; } }
  .entry-text { font-size:1.02rem; }
  .entry-meta { font-size:.85rem; opacity:.75; margin-top:.15rem; }
  button.small { font-size:.9rem; padding:.45rem .8rem; border-radius:9px; border:1px solid #b9bfc9; background:transparent; color:inherit; cursor:pointer; white-space:nowrap; }
  button.small:focus-visible { outline:4px solid #ffbf47; outline-offset:2px; }
  button.danger { border-color:#c0392b; color:#c0392b; }
  @media (prefers-color-scheme: dark){ button.danger{ color:#ff8f80; border-color:#7a2c22; } }
  form.addform label { display:block; font-weight:600; margin:.6rem 0 .3rem; }
  form.addform textarea { width:100%; font-size:1rem; padding:.6rem .7rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; min-height:5.5rem; }
  @media (prefers-color-scheme: dark){ form.addform textarea{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  form.addform textarea:focus-visible { outline:4px solid #ffbf47; outline-offset:2px; }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; }
  .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  h2.datehead { font-size:1.05rem; margin:1.4rem 0 .2rem; }
</style>
</head><body>
<a class="back" href="/you">&larr; Back</a>
<h1>Your Logbook</h1>
<p class="muted">The dated record your characters quietly keep as you share your days — plus anything you write in yourself. Each entry stays with the character you told it to; entries you add here can be recalled by any of them. Edit fixes an entry's wording in place; Forget removes it for good.</p>
<div id="status" class="status" role="status" aria-live="polite">Loading your logbook&hellip;</div>
<section id="listSec" aria-label="Logbook entries" style="display:none;">
  <h2 id="listTop" tabindex="-1" style="position:absolute;left:-9999px;">Logbook entries</h2>
  <div id="list"></div>
</section>
<section class="card" aria-label="Add an entry">
  <h2>Add an entry yourself</h2>
  <p class="muted" style="margin-top:0;">Dated today, in your own words. Any of your characters can recall entries you add here.</p>
  <form class="addform" id="addForm">
    <label for="entryText">What happened, or how the day went</label>
    <textarea id="entryText" name="entryText" required maxlength="2000"></textarea>
    <div style="margin-top:1rem;">
      <button class="pickbtn" type="submit" id="saveBtn">Save to logbook</button>
    </div>
  </form>
</section>
<section class="card" aria-labelledby="shareHead">
  <h2 id="shareHead">Memory sharing between your characters</h2>
  <p class="muted" style="margin-top:0;">Each character keeps its own memories of you. Turn sharing on and the <strong>facts</strong> you told one &mdash; memory cards and logbook lines &mdash; can surface for another, marked as secondhand, so you never say a thing twice. Their <strong>opinions</strong> and their own read of you stay their own. Off is truly off; nothing is copied.</p>
  <fieldset id="shareSet" style="border:0;padding:0;margin:0;">
    <legend style="font-weight:600;margin-bottom:.4rem;">Who shares</legend>
    <label style="display:block;margin:.3rem 0;"><input type="radio" name="shareMode" value="off"> Off &mdash; each character knows only what you told it</label>
    <label style="display:block;margin:.3rem 0;"><input type="radio" name="shareMode" value="all"> All my characters</label>
    <label style="display:block;margin:.3rem 0;"><input type="radio" name="shareMode" value="list"> Only the characters I pick</label>
  </fieldset>
  <div id="shareList" style="display:none;margin:.6rem 0 0 1.2rem;"></div>
  <div style="margin-top:1rem;">
    <button class="pickbtn" type="button" id="shareSave">Save sharing</button>
  </div>
  <div id="shareStatus" class="status" role="status" aria-live="polite" style="margin-top:.6rem;"></div>
</section>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var TOKEN=null, entries=[];
  var statusEl=document.getElementById('status');
  /* Part 129: the web's own sharing switch (Android and iPhone got theirs in Part 128). */
  var shareCompanions=[];
  function shareMode(){ var r=document.querySelector('input[name=shareMode]:checked'); return r?r.value:'off'; }
  function renderShareList(){
    var box=document.getElementById('shareList'); box.innerHTML='';
    box.style.display = shareMode()==='list' ? '' : 'none';
    if(shareMode()!=='list') return;
    if(shareCompanions.length<2){ var p=document.createElement('p'); p.className='muted'; p.textContent='Only one character has memories of you so far, so there is nobody to share with yet.'; box.appendChild(p); return; }
    shareCompanions.forEach(function(c){
      var l=document.createElement('label'); l.style.display='block'; l.style.margin='.3rem 0';
      var cb=document.createElement('input'); cb.type='checkbox'; cb.value=c.agentId; cb.checked=!!c.on; cb.setAttribute('data-share','1');
      l.appendChild(cb); l.appendChild(document.createTextNode(' '+c.name));
      box.appendChild(l);
    });
  }
  async function loadShare(){
    var st=document.getElementById('shareStatus');
    try{
      var j=await apiGet('/api/kade/memory-share');
      var mode=j.mode||'off'; var picked=(j.agents||[]);
      shareCompanions=(j.companions||[]).map(function(c){ return { agentId:c.agentId, name:c.name, on: picked.indexOf(c.agentId)>=0 }; });
      var r=document.querySelector('input[name=shareMode][value="'+mode+'"]'); if(r) r.checked=true;
      renderShareList();
    }catch(e){ st.textContent='Could not read the sharing setting just now.'; st.className='status err'; }
  }
  Array.prototype.forEach.call(document.querySelectorAll('input[name=shareMode]'), function(r){ r.addEventListener('change', renderShareList); });
  document.getElementById('shareSave').addEventListener('click', async function(){
    var st=document.getElementById('shareStatus'); var mode=shareMode();
    var agents=Array.prototype.map.call(document.querySelectorAll('#shareList input[data-share]:checked'), function(cb){ return cb.value; });
    if(mode==='list' && agents.length<2){ st.textContent='Pick at least two characters first.'; st.className='status err'; return; }
    st.textContent='Saving\u2026'; st.className='status';
    try{
      var r=await fetch('/api/kade/memory-share',{method:'PUT',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify({mode:mode,agents:agents})});
      if(!r.ok){ throw new Error(await r.text()); }
      st.textContent='Saved. It takes effect on your next message.'; st.className='status';
    }catch(e){ st.textContent='Could not save that. '+(e&&e.message?e.message.slice(0,120):''); st.className='status err'; }
  });
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  async function apiGet(p){ var r=await fetch(p,{headers:{Authorization:'Bearer '+TOKEN}}); if(!r.ok) throw new Error(await r.text()); return r.json(); }
  async function apiPost(p,body){ var r=await fetch(p,{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body||{})}); if(!r.ok){ var t=await r.text(); var msg=t; try{ msg=JSON.parse(t).error||t; }catch(e){} throw new Error(msg); } return r.json(); }
  async function apiDelete(p){ var r=await fetch(p,{method:'DELETE',headers:{Authorization:'Bearer '+TOKEN}}); if(!r.ok) throw new Error(await r.text()); return r.json(); }
  async function apiPatch(p,body){ var r=await fetch(p,{method:'PATCH',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify(body||{})}); if(!r.ok){ var t=await r.text(); var msg=t; try{ msg=JSON.parse(t).error||t; }catch(e){} throw new Error(msg); } return r.json(); }

  function prettyDate(ymd){
    try{
      var parts=ymd.split('-');
      var d=new Date(Number(parts[0]), Number(parts[1])-1, Number(parts[2]));
      return d.toLocaleDateString('en-US',{ weekday:'long', year:'numeric', month:'long', day:'numeric' });
    }catch(e){ return ymd; }
  }

  function metaLine(e){
    if(e.source==='manual'){ return 'Added by you'; }
    if(e.agentName){ return 'With '+e.agentName; }
    if(e.agentId){ return 'With one of your characters'; }
    return 'Shared — every character may recall this';
  }

  function renderList(){
    var listSec=document.getElementById('listSec'), list=document.getElementById('list');
    list.innerHTML='';
    if(!entries.length){
      listSec.style.display='none';
      setStatus('Nothing here yet. Your logbook fills up as you share your days with your characters — or add a line yourself below.');
      return;
    }
    listSec.style.display='';
    var byDate={}; var order=[];
    entries.forEach(function(e){ if(!byDate[e.date]){ byDate[e.date]=[]; order.push(e.date); } byDate[e.date].push(e); });
    order.forEach(function(date){
      var h=document.createElement('h2'); h.className='datehead'; h.textContent=prettyDate(date);
      list.appendChild(h);
      var card=document.createElement('div'); card.className='card'; card.style.marginTop='.3rem';
      byDate[date].forEach(function(e){
        var row=document.createElement('div'); row.className='entry-row';
        var left=document.createElement('div');
        var txt=document.createElement('div'); txt.className='entry-text'; txt.textContent=e.text;
        var meta=document.createElement('div'); meta.className='entry-meta'; meta.textContent=metaLine(e);
        left.appendChild(txt); left.appendChild(meta);
        var btns=document.createElement('div'); btns.style.display='flex'; btns.style.flexDirection='column'; btns.style.gap='.4rem';
        var editBtn=document.createElement('button'); editBtn.type='button'; editBtn.className='small'; editBtn.textContent='Edit';
        editBtn.setAttribute('aria-label','Edit the entry from '+prettyDate(e.date)+': '+e.text.slice(0,60));
        editBtn.addEventListener('click', function(){ editEntry(e, row, left, btns); });
        var btn=document.createElement('button'); btn.type='button'; btn.className='small danger'; btn.textContent='Forget';
        btn.setAttribute('aria-label','Forget the entry from '+prettyDate(e.date)+': '+e.text.slice(0,60));
        btn.addEventListener('click', function(){ forgetEntry(e, btn); });
        btns.appendChild(editBtn); btns.appendChild(btn);
        row.appendChild(left); row.appendChild(btns);
        card.appendChild(row);
      });
      list.appendChild(card);
    });
  }

  function editEntry(e, row, left, btns){
    /* Inline editor: the row's text becomes a textarea with Save/Cancel.
     * Focus lands in the textarea; Escape cancels; the status line announces
     * the outcome for screen readers. Wording is the only thing that changes
     * — the entry keeps its date and who-knows-it scope. */
    btns.style.display='none';
    var oldHtml=left.innerHTML; left.innerHTML='';
    var lbl=document.createElement('label'); lbl.textContent='Edit the entry from '+prettyDate(e.date); lbl.style.fontWeight='600'; lbl.style.display='block'; lbl.style.marginBottom='.3rem';
    var taId='edit_'+e.id; lbl.setAttribute('for',taId);
    var ta=document.createElement('textarea'); ta.id=taId; ta.value=e.text; ta.maxLength=2000;
    ta.style.width='100%'; ta.style.minHeight='5rem'; ta.style.fontSize='1rem'; ta.style.padding='.5rem .6rem'; ta.style.borderRadius='10px';
    var actions=document.createElement('div'); actions.style.marginTop='.5rem'; actions.style.display='flex'; actions.style.gap='.6rem';
    var save=document.createElement('button'); save.type='button'; save.className='small'; save.textContent='Save';
    var cancel=document.createElement('button'); cancel.type='button'; cancel.className='small'; cancel.textContent='Cancel';
    function restore(){ left.innerHTML=oldHtml; btns.style.display=''; }
    cancel.addEventListener('click', function(){ restore(); setStatus('Edit cancelled.'); });
    ta.addEventListener('keydown', function(ev){ if(ev.key==='Escape'){ restore(); setStatus('Edit cancelled.'); } });
    save.addEventListener('click', async function(){
      var text=(ta.value||'').trim();
      if(!text){ setStatus('Write something first, or use Forget to remove the entry.', true); ta.focus(); return; }
      save.disabled=true; cancel.disabled=true;
      try{
        await apiPatch('/api/diary/'+encodeURIComponent(e.id),{ text:text });
        e.text=text;
        renderList();
        setStatus('Entry updated.');
      }catch(err){ save.disabled=false; cancel.disabled=false; setStatus('Could not save the edit: '+err.message, true); }
    });
    actions.appendChild(save); actions.appendChild(cancel);
    left.appendChild(lbl); left.appendChild(ta); left.appendChild(actions);
    ta.focus();
  }

  async function forgetEntry(e, btn){
    if(!window.confirm('Forget this entry for good?\\n\\n'+e.text)){ return; }
    btn.disabled=true;
    try{
      await apiDelete('/api/diary/'+encodeURIComponent(e.id));
      entries=entries.filter(function(x){ return x.id!==e.id; });
      renderList();
      setStatus('Entry forgotten.');
      var top=document.getElementById('listTop'); if(top){ top.focus(); }
    }catch(err){ btn.disabled=false; setStatus('Could not forget that entry: '+err.message, true); }
  }

  document.getElementById('addForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    var ta=document.getElementById('entryText'); var text=(ta.value||'').trim();
    if(!text){ setStatus('Write a line first.', true); ta.focus(); return; }
    var saveBtn=document.getElementById('saveBtn'); saveBtn.disabled=true;
    try{
      await apiPost('/api/diary',{ text:text });
      ta.value='';
      setStatus('Saved to your logbook.');
      await loadList();
    }catch(err){ setStatus('Could not save: '+err.message, true); }
    saveBtn.disabled=false;
  });

  async function loadList(){
    var data=await apiGet('/api/diary');
    entries=data.entries||[];
    renderList();
    if(entries.length){
      var n=entries.length;
      setStatus(String(n)+(n===1?' entry':' entries')+' in your logbook, newest first.'+(data.enabled===false?' The logbook is currently paused — nothing new is being written.':''));
    } else if(data.enabled===false){
      setStatus('The logbook is currently paused.');
    }
  }

  (async function init(){
    TOKEN=await getToken();
    if(!TOKEN){ setStatus('Please sign in on the main site first, then come back to this page.', true); return; }
    try{ await loadList(); }
    catch(e){ setStatus('Could not load your logbook just now. Pull to refresh or try again in a moment.', true); }
    loadShare();
  })();
})();
</script>
</body></html>`;

/* KADE Aug 9 2026 — THE FRONT DOOR (her registration overhaul): a public
 * ask-in page. No account needed — that's the point. Honeypot + server-side
 * rate limit carry the abuse load; the submit rings her phone. */
const requestAccessHtml = `<!doctype html><html lang="en"><head><title>Request an account — Kade Murdock</title>${SHARED_HEAD}
<style>
  form label { display:block; font-weight:600; margin:.9rem 0 .3rem; }
  /* Nov 10 2026: field edges were 1.7 to 1 against the page (the rule is 3 to 1), the text boxes
     39 pixels tall, and the two small links 22; the page had no main landmark. */
  form input[type=text], form textarea { width:100%; font-size:1rem; padding:.6rem .7rem; min-height:44px; border-radius:10px; border:1px solid #6b7280; background:#fff; color:#16181d; }
  form textarea { min-height:5rem; }
  @media (prefers-color-scheme: dark){ form input[type=text], form textarea{ background:#242830; color:#e7e9ee; border-color:#8a919c; } }
  form input[type=text]:focus-visible, form textarea:focus-visible, form label.choice input:focus-visible, p.ways a:focus-visible { outline:3px solid #1d55d0; outline-offset:2px; }
  @media (prefers-color-scheme: dark){ form input[type=text]:focus-visible, form textarea:focus-visible, form label.choice input:focus-visible, p.ways a:focus-visible { outline-color:#ffbf47; } }
  p.ways a { display:inline-block; padding:.7rem .15rem; font-weight:600; }
  #status:empty { background:transparent; padding:0; }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; margin-top:1rem; }
  .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  .hp { position:absolute; left:-9999px; height:1px; overflow:hidden; }
  fieldset.sightq { border:1px solid #6b7280; border-radius:10px; margin:1.1rem 0 .3rem; padding:.4rem .9rem .7rem; }
  @media (prefers-color-scheme: dark){ fieldset.sightq{ border-color:#8a919c; } }
  fieldset.sightq legend { font-weight:600; padding:0 .3rem; }
  fieldset.sightq p { margin:.2rem 0 .5rem; }
  form label.choice { font-weight:400; display:flex; align-items:center; gap:.6rem; margin:.35rem 0; min-height:44px; cursor:pointer; }
  form label.choice input { width:1.3rem; height:1.3rem; flex:none; }
</style>
</head><body>
<a class="back" href="/login">&larr; Back to sign in</a>
<main>
<h1>Request an account</h1>
<p class="muted">Want to play or download Kade’s published recordings, or use the platform? Tell Kade a little about yourself below. She reviews requests before approving account access, which helps keep spam out. Published recordings are free once you have an account. Family Library access is separate, and a donation is never required.</p>
<p class="ways">Already have a code? <a href="/register">Create your account</a>. Already registered? <a href="/login">Sign in</a>.</p>
<div id="status" class="status" role="status" aria-live="polite" tabindex="-1"></div>
<form id="askForm">
  <label for="name">What do people call you?</label>
  <input type="text" id="name" required maxlength="80" autocomplete="name">
  <label for="contact">How can Kade reach you? (phone or email)</label>
  <input type="text" id="contact" required maxlength="160" autocomplete="tel" aria-describedby="contactHelp">
  <p id="contactHelp" class="muted">A phone number, an email address, or both. With only a phone number, Kade-AI calls you once you&rsquo;re approved and reads you how to sign in.</p>
  <fieldset class="sightq" aria-describedby="sightHelp">
    <legend>Will you be looking at the screen, or listening?</legend>
    <p id="sightHelp" class="muted">This only decides whether moving pictures and video faces are turned on for you. Nothing else changes, and it can be changed later.</p>
    <label class="choice"><input type="radio" name="sight" value="sighted"> I&rsquo;ll look at the screen</label>
    <label class="choice"><input type="radio" name="sight" value="nonvisual"> I&rsquo;ll listen, I use a screen reader</label>
    <label class="choice"><input type="radio" name="sight" value="unsaid"> I&rsquo;d rather not say</label>
  </fieldset>
  <label for="who">Tell Kade a little about yourself.</label>
  <textarea id="who" required maxlength="1200"></textarea>
  <label for="why">What would you like to watch or use? (optional)</label>
  <textarea id="why" maxlength="1200"></textarea>
  <div class="hp" aria-hidden="true"><label for="website">Website</label><input type="text" id="website" tabindex="-1" autocomplete="off"></div>
  <button class="pickbtn" type="submit" id="sendBtn">Send my request</button>
</form>
</main>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  document.getElementById('askForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    var btn=document.getElementById('sendBtn'); btn.disabled=true;
    setStatus('Sending…');
    try{
      var r=await fetch('/api/access-request',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({
        name:document.getElementById('name').value,
        contact:document.getElementById('contact').value,
        whoYouAre:document.getElementById('who').value,
        whyHere:document.getElementById('why').value,
        sight:(function(){ var c=document.querySelector('input[name=sight]:checked'); return c?c.value:'unsaid'; })(),
        website:document.getElementById('website').value
      })});
      var d=await r.json();
      if(r.ok && d.ok){ setStatus(d.message||'Request sent.'); document.getElementById('askForm').style.display='none'; try{ statusEl.focus(); }catch(e){} /* the Send button is gone with the form; focus stays on the page, on the answer */ }
      else setStatus(d.error||'Something hiccuped — try again.', true);
    }catch(e){ setStatus('Could not send just now — try again in a minute.', true); }
    btn.disabled=false;
  });
})();
</script>
</body></html>`;

/* Password reset by phone call (Sep 22 2026): for accounts that sign in with a
 * phone number, whose placeholder email can never receive the website's reset
 * link. Two steps on one page; focus moves to each step's heading so a screen
 * reader lands in the right place. The API is kadePhoneReset.js. */
const phoneResetHtml = `<!doctype html><html lang="en"><head><title>Reset your password by phone — Kade-AI</title>${SHARED_HEAD}
<style>
  form label { display:block; font-weight:600; margin:.9rem 0 .3rem; }
  form input { width:100%; font-size:1.1rem; padding:.6rem .7rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; }
  @media (prefers-color-scheme: dark){ form input{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; margin-top:1rem; }
  .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  h2:focus { outline:none; }
</style>
</head><body>
<a class="back" href="/login">&larr; Back to sign in</a>
<h1>Reset your password by phone</h1>
<p class="muted">For accounts that sign in with a phone number. Kade-AI calls that phone from 833-530-0313 and reads you a six-digit code. If you sign in with an email address, use <a href="/forgot-password">the email reset</a> instead.</p>
<div id="status" class="status" role="status" aria-live="polite"></div>
<section id="step1">
  <h2 id="h1" tabindex="-1">Step 1: Get a code</h2>
  <form id="callForm">
    <label for="phone">Your phone number</label>
    <input type="tel" id="phone" required maxlength="20" autocomplete="tel" inputmode="tel">
    <button class="pickbtn" type="submit" id="callBtn">Call me with a code</button>
  </form>
</section>
<section id="step2" hidden>
  <h2 id="h2" tabindex="-1">Step 2: Type the code and a new password</h2>
  <form id="resetForm">
    <label for="code">Six-digit code from the call</label>
    <input type="text" id="code" required maxlength="12" autocomplete="one-time-code" inputmode="numeric">
    <label for="pw1">New password (8 characters or more)</label>
    <input type="password" id="pw1" required minlength="8" maxlength="128" autocomplete="new-password">
    <label for="pw2">Type the new password again</label>
    <input type="password" id="pw2" required minlength="8" maxlength="128" autocomplete="new-password">
    <button class="pickbtn" type="submit" id="resetBtn">Change my password</button>
  </form>
  <p><button class="pickbtn" type="button" id="againBtn">Call me again</button></p>
</section>
<section id="done" hidden>
  <h2 id="h3" tabindex="-1">All set</h2>
  <p><a class="pickbtn" href="/login">Go to sign in</a></p>
</section>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  function show(id, heading){ ['step1','step2','done'].forEach(function(s){ document.getElementById(s).hidden = (s!==id); }); document.getElementById(heading).focus(); }
  async function post(path, body){
    var r=await fetch(path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
    var d={}; try{ d=await r.json(); }catch(e){}
    return {ok:r.ok, data:d};
  }
  async function askForCall(){
    var btn=document.getElementById('callBtn'); btn.disabled=true;
    setStatus('Asking for the call…');
    try{
      var out=await post('/api/kade/phone-reset/start',{phone:document.getElementById('phone').value});
      if(out.ok){ show('step2','h2'); setStatus(out.data.message||'Calling now.'); }
      else setStatus(out.data.message||'That did not work. Try again in a minute.', true);
    }catch(e){ setStatus('Could not reach Kade-AI just now. Try again in a minute.', true); }
    btn.disabled=false;
  }
  document.getElementById('callForm').addEventListener('submit', function(ev){ ev.preventDefault(); askForCall(); });
  document.getElementById('againBtn').addEventListener('click', function(){ show('step1','h1'); setStatus('Check the number, then choose Call me with a code.'); });
  document.getElementById('resetForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    var a=document.getElementById('pw1').value, b=document.getElementById('pw2').value;
    if(a!==b){ setStatus('The two passwords are different. Type them again.', true); document.getElementById('pw1').focus(); return; }
    var btn=document.getElementById('resetBtn'); btn.disabled=true;
    setStatus('Changing your password…');
    try{
      var out=await post('/api/kade/phone-reset/finish',{phone:document.getElementById('phone').value, code:document.getElementById('code').value, password:a});
      if(out.ok){ show('done','h3'); setStatus(out.data.message||'Your password is changed.'); }
      else { setStatus(out.data.message||'That did not work. Try again.', true); document.getElementById('code').focus(); }
    }catch(e){ setStatus('Could not reach Kade-AI just now. Try again in a minute.', true); }
    btn.disabled=false;
  });
})();
</script>
</body></html>`;

/* Tell Kade how it's going (Part 269, Sep 23 2026). Android's More > "Send
 * feedback" row has opened /feedback since Sep 4, and until now that URL was a
 * 404. This page is the fix for every phone already installed: the app's web
 * view carries the site's sign-in cookie, so the page gets a token from
 * /api/auth/refresh and posts to the same /api/kade/feedback the iPhone uses.
 * Real fieldset and legend radios, a labelled text box, focus moved to the
 * heading or the error, and nothing timed. */
const feedbackFormHtml = `<!doctype html><html lang="en"><head><title>Tell Kade how it's going — Kade-AI</title>${SHARED_HEAD}
<style>
  form fieldset { border:1px solid #b9bfc9; border-radius:12px; padding:.8rem 1rem; margin:1rem 0; }
  form legend { font-weight:700; font-size:1.15rem; padding:0 .3rem; }
  form .choice { display:flex; align-items:center; gap:.6rem; margin:.6rem 0; font-size:1.1rem; }
  form .choice input { width:1.4rem; height:1.4rem; margin:0; }
  form label.block { display:block; font-weight:600; margin:.9rem 0 .3rem; font-size:1.1rem; }
  form textarea { width:100%; min-height:8rem; font-size:1.05rem; padding:.6rem .7rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; box-sizing:border-box; }
  @media (prefers-color-scheme: dark){ form textarea{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } form fieldset{ border-color:#3a3f49; } }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; margin:1rem .5rem 0 0; text-decoration:none; }
  .pickbtn:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  h2:focus, #err:focus { outline:none; }
  #err { color:#b3261e; font-weight:600; }
  @media (prefers-color-scheme: dark){ #err { color:#ffb4ab; } }
</style>
</head><body>
<a class="back" href="/c/new">&larr; Back to chat</a>
<h1>Tell Kade how it&rsquo;s going</h1>
<p class="muted">Say how the app is going, report something broken, or share an idea. It goes straight to Kade with your name on it.</p>
<div id="status" class="status" role="status" aria-live="polite"></div>
<p id="err" tabindex="-1" hidden></p>
<section id="signin" hidden>
  <h2 id="hs" tabindex="-1">Sign in first</h2>
  <p>Reports carry your name so Kade can follow up with you.</p>
  <p><a class="pickbtn" href="/login">Sign in</a></p>
</section>
<section id="formSection">
<form id="fbForm" novalidate>
  <fieldset>
    <legend>How&rsquo;s it going?</legend>
    <div class="choice"><input type="radio" name="how" id="how-good" value="feedback"><label for="how-good">Going well</label></div>
    <div class="choice"><input type="radio" name="how" id="how-bad" value="bug"><label for="how-bad">Something&rsquo;s not right</label></div>
    <div class="choice"><input type="radio" name="how" id="how-idea" value="feature"><label for="how-idea">I have an idea</label></div>
  </fieldset>
  <label class="block" for="detail">Tell Kade more</label>
  <p class="muted" id="detailHint">You can skip this when it&rsquo;s going well. For a problem, say what you did and what happened.</p>
  <textarea id="detail" maxlength="8000" aria-describedby="detailHint"></textarea>
  <button class="pickbtn" type="submit" id="sendBtn">Send to Kade</button>
</form>
</section>
<section id="done" hidden>
  <h2 id="hd" tabindex="-1">Sent. Thank you &mdash; Kade will see it.</h2>
  <p><a class="pickbtn" href="/c/new">Back to chat</a><button class="pickbtn" type="button" id="againBtn">Send another</button></p>
</section>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var TOKEN=null;
  var statusEl=document.getElementById('status'), errEl=document.getElementById('err');
  function status(t){ statusEl.textContent=t; }
  function fail(t){ status(''); errEl.textContent=t; errEl.hidden=false; errEl.focus(); }
  function clearErr(){ errEl.hidden=true; errEl.textContent=''; }
  function param(n){ try{ return new URLSearchParams(location.search).get(n)||''; }catch(e){ return ''; } }
  function platform(){
    var app=param('app'); if(app==='android'||app==='ios') return app;
    var ua=navigator.userAgent||''; if(/Android/i.test(ua)) return 'android'; if(/iPhone|iPad|iPod/i.test(ua)) return 'ios'; return 'web';
  }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:'{}'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  function show(id, heading){ ['formSection','done','signin'].forEach(function(s){ document.getElementById(s).hidden=(s!==id); }); if(heading) document.getElementById(heading).focus(); }
  (async function(){ TOKEN=await getToken(); if(!TOKEN) show('signin','hs'); })();
  document.getElementById('fbForm').addEventListener('submit', async function(ev){
    ev.preventDefault(); clearErr();
    var picked=document.querySelector('input[name="how"]:checked');
    if(!picked){ fail('First choose how it is going: Going well, Something is not right, or I have an idea.'); return; }
    var detail=document.getElementById('detail').value.trim();
    if(picked.value!=='feedback' && detail.length<3){ fail(picked.value==='bug' ? 'Say a little about what went wrong, then send.' : 'Say a little about your idea, then send.'); return; }
    if(!detail) detail='Going well.';
    if(!TOKEN) TOKEN=await getToken();
    if(!TOKEN){ show('signin','hs'); return; }
    var subject={feedback:'Going well',bug:'Something is not right',feature:'An idea'}[picked.value];
    var btn=document.getElementById('sendBtn'); btn.disabled=true; status('Sending…');
    try{
      var r=await fetch('/api/kade/feedback',{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},
        body:JSON.stringify({category:picked.value, subject:subject, detail:detail, surface:'web', platform:platform(), appVersion:param('version'), entry:'how-its-going'})});
      var d={}; try{ d=await r.json(); }catch(e){}
      if(r.ok){ document.getElementById('fbForm').reset(); status(''); show('done','hd'); }
      else if(r.status===401){ TOKEN=null; status(''); show('signin','hs'); }
      else fail(d.error||'Could not send just now. Your words are still here; try again in a minute.');
    }catch(e){ fail('Could not reach Kade-AI just now. Your words are still here; try again in a minute.'); }
    btn.disabled=false;
  });
  document.getElementById('againBtn').addEventListener('click', function(){ clearErr(); status(''); show('formSection'); document.getElementById('how-good').focus(); });
})();
</script>
</body></html>`;

/* Admin review page — the other side of the door. */
const accessRequestsHtml = `<!doctype html><html lang="en"><head><title>Access Requests — Kade-AI</title>${SHARED_HEAD}
<style>
  .req { border-bottom:1px solid #e3e6ea; padding:1rem 0; }
  @media (prefers-color-scheme: dark){ .req{ border-color:#2c2f37; } }
  .req h3 { margin:.1rem 0 .3rem; }
  .req .meta { font-size:.9rem; opacity:.75; }
  .req p { margin:.4rem 0; }
  .actions { display:flex; gap:.6rem; flex-wrap:wrap; margin-top:.6rem; }
  button.small { font-size:.95rem; padding:.5rem .9rem; border-radius:9px; border:1px solid #b9bfc9; background:transparent; color:inherit; cursor:pointer; }
  button.approve { border-color:#1f7a49; color:#1f7a49; font-weight:700; }
  button.deny { border-color:#c0392b; color:#c0392b; }
  @media (prefers-color-scheme: dark){ button.approve{ color:#7fd4a5; border-color:#2c5c42; } button.deny{ color:#ff8f80; border-color:#7a2c22; } }
  .blessing { background:rgba(31,122,73,.08); border-radius:10px; padding:.7rem .8rem; margin-top:.5rem; }
  .emailrow { margin-top:.6rem; }
  .emailrow label { display:block; font-size:.95rem; margin-bottom:.25rem; }
  .emailrow input { font-size:1rem; padding:.5rem .6rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; width:min(26rem,100%); }
  @media (prefers-color-scheme: dark){ .emailrow input{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  .blessing p { white-space:pre-line; }
  fieldset.sightrow { border:1px solid #d5d9df; border-radius:10px; margin:.7rem 0 0; padding:.3rem .8rem .5rem; }
  @media (prefers-color-scheme: dark){ fieldset.sightrow{ border-color:#3a3f49; } }
  fieldset.sightrow legend { font-size:.95rem; font-weight:600; padding:0 .3rem; }
  label.choice { display:flex; align-items:center; gap:.5rem; min-height:40px; cursor:pointer; }
  label.choice input { width:1.2rem; height:1.2rem; }
  .callrow { margin-top:.6rem; }
</style>
</head><body>
<a class="back" href="/you">&larr; Back</a>
<h1>Access Requests</h1>
<p class="muted">People knocking at the door. Approving MAKES their account right there &mdash; then the sign-in text writes itself, and you copy it and send it to them. An account is filed under an email address or a phone number, whichever they have; the box on their card is filled in from what they left, and you can change it.</p>
<div id="status" class="status" role="status" aria-live="polite">Loading&hellip;</div>
<p><label><input type="checkbox" id="showall"> Show everyone, including the ones already handled</label></p>
<div id="list"></div>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var TOKEN=null;
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  async function api(method, path, body){ var r=await fetch(path,{method:method,headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}); if(!r.ok){ var t=await r.text(); var m=t; try{ m=JSON.parse(t).error||t; }catch(e){} throw new Error(m); } return r.json(); }
  function prettyWhen(iso){ try{ return new Date(iso).toLocaleString('en-US',{month:'long',day:'numeric',hour:'numeric',minute:'2-digit'}); }catch(e){ return iso; } }

  function render(reqs){
    var list=document.getElementById('list'); list.innerHTML='';
    if(!reqs.length){ setStatus('Nobody at the door, and nobody waiting on an account.'); return; }
    setStatus(reqs.length+(reqs.length===1?' person':' people')+' needing something from you.');
    reqs.forEach(function(rq){
      var d=document.createElement('div'); d.className='req';
      var h=document.createElement('h3'); h.textContent=rq.name; d.appendChild(h);
      var meta=document.createElement('div'); meta.className='meta'; meta.textContent='Asked '+prettyWhen(rq.createdAt)+' · reach them at: '+rq.contact; d.appendChild(meta);
      if(rq.status!=='pending'){
        var st=document.createElement('div'); st.className='meta';
        st.textContent = rq.status==='denied' ? 'Denied.'
          : (rq.hasAccount ? ('Approved — account made; they sign in with '+loginShown(rq)+'.')
                           : 'Approved, but no account was ever made. Approving again makes it.');
        d.appendChild(st);
      }
      var who=document.createElement('p'); who.textContent='Who: '+rq.whoYouAre; d.appendChild(who);
      if(rq.whyHere){ var why=document.createElement('p'); why.textContent='Why: '+rq.whyHere; d.appendChild(why); }
      /* Sep 8 2026: an account is keyed by email, and the door takes any
         contact. Prefilled when they gave one, empty and waiting when they
         did not -- approving without it cannot make the account. */
      /* Oct 29 2026 (review): a card whose account is already made gets no
         Approve/Deny, no account box and no door-time screen question; it
         shows the account's own screen setting, the welcome call, and
         nothing that would act on the request again. */
      var hasAcct = rq.status==='approved' && rq.hasAccount;
      if(hasAcct){
        d.appendChild(acctSightRow(rq));
        if(rq.usesPhoneLogin){ d.appendChild(callRow(rq, d)); }
        list.appendChild(d);
        return;
      }
      var er=document.createElement('div'); er.className='emailrow';
      var lb=document.createElement('label'); lb.setAttribute('for','em_'+rq.id);
      lb.textContent='Email address or phone number for their account';
      var inp=document.createElement('input'); inp.type='text'; inp.id='em_'+rq.id;
      inp.autocapitalize='off'; inp.setAttribute('autocomplete','off'); inp.spellcheck=false;
      var found=(rq.contact||'').match(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}/);
      var digits=(rq.contact||'').replace(/\\D/g,'');
      if(digits.length===11 && digits.charAt(0)==='1'){ digits=digits.slice(1); }
      inp.value = (rq.accountEmail && !rq.usesPhoneLogin) ? rq.accountEmail
        : (found ? found[0] : (digits.length===10 ? digits : (rq.usesPhoneLogin ? loginShown(rq).split('-').join('') : '')));
      inp.placeholder = 'an email address or a 10-digit phone number';
      er.appendChild(lb); er.appendChild(inp); d.appendChild(er);
      /* Oct 29 2026: what they said about the screen. Prefilled with their
         answer; whatever is picked here when approving goes on the account. */
      var sf=document.createElement('fieldset'); sf.className='sightrow';
      var lg=document.createElement('legend'); lg.textContent='Will '+rq.name+' look at the screen, or listen?'; sf.appendChild(lg);
      var said=document.createElement('p'); said.className='meta';
      said.textContent = rq.sight==='sighted' ? 'They said they will look at the screen.'
        : (rq.sight==='nonvisual' ? 'They said they will listen with a screen reader.' : 'They did not say.');
      sf.appendChild(said);
      [['sighted','Looks at the screen'],['nonvisual','Listens, uses a screen reader'],['unsaid','Not said']].forEach(function(o){
        var l=document.createElement('label'); l.className='choice';
        var r=document.createElement('input'); r.type='radio'; r.name='sight_'+rq.id; r.value=o[0];
        r.checked = (rq.sight||'unsaid')===o[0];
        l.appendChild(r); l.appendChild(document.createTextNode(' '+o[1])); sf.appendChild(l);
      });
      d.appendChild(sf);
      var acts=document.createElement('div'); acts.className='actions';
      var ok=document.createElement('button'); ok.type='button'; ok.className='small approve'; ok.textContent='Approve (adult)';
      var okC=document.createElement('button'); okC.type='button'; okC.className='small approve'; okC.textContent='Approve (kid)';
      var no=document.createElement('button'); no.type='button'; no.className='small deny'; no.textContent='Deny';
      ok.addEventListener('click', function(){ decide(rq,'approve','adult',d,inp); });
      okC.addEventListener('click', function(){ decide(rq,'approve','child',d,inp); });
      no.addEventListener('click', function(){ decide(rq,'deny',null,d); });
      acts.appendChild(ok); acts.appendChild(okC); acts.appendChild(no); d.appendChild(acts);
      list.appendChild(d);
    });
  }

  /* Oct 29 2026: phone-only accounts have no inbox, so the platform calls them
     and reads the sign-in aloud. This row says how that went, and can call
     again with a fresh password (the old one was never kept). */
  /* A phone-number account's placeholder address, said as the number they type. */
  function loginShown(rq){
    var m=(rq.accountEmail||'').match(/^p(\\d{3})(\\d{3})(\\d{4})@/);
    return m ? (m[1]+'-'+m[2]+'-'+m[3]) : (rq.accountEmail||'');
  }
  function sightWords(v){
    return v==='sighted' ? 'looks at the screen'
      : (v==='nonvisual' ? 'listens with a screen reader' : 'not set');
  }
  /* Oct 29 2026 (review): the account's CURRENT screen setting, changed here
     with its own save, never by approving again. */
  function acctSightRow(rq){
    var sf=document.createElement('fieldset'); sf.className='sightrow';
    var lg=document.createElement('legend'); lg.textContent='Screen setting on '+rq.name+"'s account"; sf.appendChild(lg);
    var now=document.createElement('p'); now.className='meta'; now.id='sightnow_'+rq.id;
    var known = rq.accountSight!==undefined;
    now.textContent = known ? ('Right now: '+sightWords(rq.accountSight)+'.')
      : 'I could not read the current setting. Picking one below and saving still works.';
    sf.appendChild(now);
    [['sighted','Looks at the screen'],['nonvisual','Listens, uses a screen reader'],['unsaid','Not set']].forEach(function(o){
      var l=document.createElement('label'); l.className='choice';
      var r=document.createElement('input'); r.type='radio'; r.name='acctsight_'+rq.id; r.value=o[0];
      r.checked = known && (rq.accountSight||'unsaid')===o[0];
      l.appendChild(r); l.appendChild(document.createTextNode(' '+o[1])); sf.appendChild(l);
    });
    var sb=document.createElement('button'); sb.type='button'; sb.className='small';
    sb.textContent='Save the screen setting';
    sb.setAttribute('aria-describedby', now.id);
    sb.addEventListener('click', async function(){
      var picked=sf.querySelector('input[name="acctsight_'+rq.id+'"]:checked');
      if(!picked){ setStatus('Pick one of the three first.', true); return; }
      sb.disabled=true;
      try{
        var d=await api('PUT','/api/admin/access-requests/'+rq.id+'/sight',{sight:picked.value});
        rq.accountSight=d.accountSight===undefined?null:d.accountSight;
        now.textContent='Right now: '+sightWords(rq.accountSight)+'.';
        setStatus('Saved. '+rq.name+"'s account: "+sightWords(rq.accountSight)+'.');
      }catch(e){ setStatus('That did not go through: '+e.message, true); }
      sb.disabled=false;
    });
    var sa=document.createElement('div'); sa.className='actions'; sa.appendChild(sb); sf.appendChild(sa);
    return sf;
  }
  function callText(rq){
    var s=rq.welcomeCallStatus||'';
    if(s==='placed') return 'Welcome call placed '+prettyWhen(rq.welcomeCallAt)+'. '
      +(rq.welcomeCallOutcome||'How it went is not known yet; open this page again in a few minutes.');
    if(s==='failed') return 'The welcome call on '+prettyWhen(rq.welcomeCallAt)+' could not be placed'+(rq.welcomeCallNote?(': '+rq.welcomeCallNote):'')+'. Read them the password yourself, or press Call again.';
    if(s==='off') return 'Welcome calls were switched off when they were approved, so nobody has read them their password.';
    if(s==='not-needed') return 'You said they are already signed in.';
    return 'This phone-number account was made before welcome calls, so nobody has read them their password. If they have not been able to sign in, call them.';
  }
  /* "Call again" once a call has been tried; before that, say what it does. */
  function callLabel(rq){
    var s=rq.welcomeCallStatus||'';
    return (s==='placed'||s==='failed') ? 'Call again' : ('Make a new password and call '+rq.name);
  }
  function callRow(rq, card){
    var wc=document.createElement('div'); wc.className='callrow';
    var wp=document.createElement('p'); wp.id='calltext_'+rq.id; wp.textContent=callText(rq); wc.appendChild(wp);
    var hint=document.createElement('p'); hint.className='meta'; hint.id='callhint_'+rq.id;
    hint.textContent='Calling makes a new password first, so the old one stops working. A voicemail never hears the password.';
    wc.appendChild(hint);
    var acts=document.createElement('div'); acts.className='actions';
    var cb=document.createElement('button'); cb.type='button'; cb.className='small approve';
    cb.textContent=callLabel(rq);
    cb.setAttribute('aria-describedby', wp.id+' '+hint.id);
    var nb=null;
    cb.addEventListener('click', function(){ callAgain(rq, card, wp, cb, nb); });
    acts.appendChild(cb);
    if(rq.welcomeCallStatus!=='not-needed'){
      nb=document.createElement('button'); nb.type='button'; nb.className='small';
      nb.textContent=rq.name+' is already signed in';
      nb.addEventListener('click', async function(){
        try{ await api('POST','/api/admin/access-requests/'+rq.id+'/welcome-call',{skip:true});
          rq.welcomeCallStatus='not-needed'; rq.welcomeCallSettled=true; wp.textContent=callText(rq);
          cb.textContent=callLabel(rq); nb.remove(); cb.focus();
          setStatus('Noted. '+rq.name+' will not be called, and their card leaves your list next time.');
        }catch(e){ setStatus('That did not go through: '+e.message, true); }
      });
      acts.appendChild(nb);
    }
    wc.appendChild(acts);
    return wc;
  }
  async function callAgain(rq, card, line, btn, signedInBtn){
    if(!window.confirm('This replaces '+rq.name+"'s password with a new one, then calls "+loginShown(rq)+' to read it to them. Go ahead?')) return;
    btn.disabled=true;
    setStatus('Checking the phone line, then making a new password and calling '+rq.name+'…');
    try{
      var d=await api('POST','/api/admin/access-requests/'+rq.id+'/welcome-call',{});
      rq.welcomeCallStatus=d.welcomeCallStatus; rq.welcomeCallAt=new Date().toISOString();
      rq.welcomeCallOutcome=''; rq.welcomeCallResult=''; rq.welcomeCallSettled=false;
      if(d.welcomeCallStatus!=='placed'){ rq.welcomeCallNote=''; }
      line.textContent = d.welcomeCallStatus==='placed' ? callText(rq)
        : ('The call on '+prettyWhen(rq.welcomeCallAt)+' did not go through after the new password was made. Read them the new password below.');
      btn.textContent=callLabel(rq);
      var b=document.createElement('div'); b.className='blessing';
      var p=document.createElement('p'); p.textContent=d.readyMessage; b.appendChild(p);
      var cp=document.createElement('button'); cp.type='button'; cp.className='small'; cp.textContent='Copy the message';
      cp.addEventListener('click', async function(){ try{ await navigator.clipboard.writeText(d.readyMessage); setStatus('Copied.'); }catch(e){ setStatus('Select and copy the text above.', true); } });
      b.appendChild(cp); card.appendChild(b);
      setStatus(d.welcomeCallStatus==='placed'
        ? ('New password made, and calling '+rq.name+' now to read it. The message is below their card.')
        : ('New password made, but the call did not go through, so the old password no longer works. Read them the new one: the message is below their card.'), d.welcomeCallStatus!=='placed');
    }catch(e){ setStatus('That did not go through: '+e.message, true); }
    btn.disabled=false;
  }

  async function decide(rq, action, audience, card, emailInput){
    try{
      var body = audience?{audience:audience}:{};
      var picked=card.querySelector('input[name="sight_'+rq.id+'"]:checked');
      if(audience && picked && picked.value!==(rq.sight||'unsaid')){ body.sight = picked.value==='unsaid' ? null : picked.value; }
      if(audience && emailInput){
        var em=(emailInput.value||'').trim();
        if(!em){
          emailInput.focus();
          setStatus('I need an email address or a phone number to make '+rq.name+"'s account — type one in the box on their card, then approve.", true);
          return;
        }
        /* Whichever they have: an address goes in as the login, ten digits
           become the login instead. The server keeps the same opinion. */
        var dg=em.replace(/\\D/g,'');
        if(dg.length===11 && dg.charAt(0)==='1'){ dg=dg.slice(1); }
        if(em.indexOf('@')>0){ body.email=em; }
        else if(dg.length===10){ body.phone=dg; }
        else {
          emailInput.focus();
          setStatus("That is not an email address or a 10-digit phone number.", true);
          return;
        }
      }
      var d=await api('POST','/api/admin/access-requests/'+rq.id+'/'+action, body);
      if(action==='approve'){
        var b=document.createElement('div'); b.className='blessing';
        var p=document.createElement('p'); p.textContent=d.readyMessage; b.appendChild(p);
        var cp=document.createElement('button'); cp.type='button'; cp.className='small'; cp.textContent='Copy the message';
        cp.addEventListener('click', async function(){ try{ await navigator.clipboard.writeText(d.readyMessage); setStatus('Copied — send it to '+rq.contact); }catch(e){ setStatus('Select and copy the text above.', true); } });
        b.appendChild(cp);
        card.appendChild(b);
        card.querySelectorAll('.actions button').forEach(function(x){ x.disabled=true; });
        ALL.forEach(function(r){ if(r.id===rq.id){ r.status='approved'; r.hasAccount=Boolean(d.accountCreated||d.alreadyHadAccount); r.accountEmail=d.email||r.accountEmail; r.usesPhoneLogin=Boolean(d.usesPhoneLogin); if(d.welcomeCallStatus){ r.welcomeCallStatus=d.welcomeCallStatus; r.welcomeCallAt=new Date().toISOString(); r.welcomeCallSettled=false; } if(d.sight!==undefined){ r.sight=d.sight; } } });
        var callNote = d.welcomeCallStatus==='placed' ? ' Calling them now to read it to them.'
          : (d.welcomeCallStatus ? ' The welcome call could not be placed, so read it to them.' : '');
        setStatus((d.emailNotice ? d.emailNotice + ' ' : '') + callNote + ' ' + (d.accountCreated
          ? ('Account made for '+rq.name+' — they sign in with '+(d.loginId||d.email)+'. The message is below their card.')
          : (d.alreadyHadAccount
              ? (rq.name+' already had an account under '+d.email+' — the message below says so.')
              : ('Approved '+rq.name+', but no account was made — read the message below their card.'))));
      } else {
        card.style.opacity=.45;
        card.querySelectorAll('.actions button').forEach(function(x){ x.disabled=true; });
        ALL.forEach(function(r){ if(r.id===rq.id){ r.status='denied'; } });
        setStatus('Denied. Nothing was sent to them.');
      }
    }catch(e){ setStatus('That did not go through: '+e.message, true); }
  }

  var ALL=[];
  function needsMe(r){
    return r.status==='pending' || (r.status==='approved' && !r.hasAccount)
      /* Oct 29 2026: phone-number accounts until a person has heard the call
         for 20 seconds, or Kade says they are already signed in. Voicemail,
         no answer, a short call or a failed one keep the card here. */
      || (r.status==='approved' && r.hasAccount && r.usesPhoneLogin && !r.welcomeCallSettled);
  }
  function draw(){
    var showAll=document.getElementById('showall').checked;
    render(ALL.filter(function(r){ return showAll || needsMe(r); }));
  }
  (async function init(){
    TOKEN=await getToken();
    if(!TOKEN){ setStatus('Sign in on the main site first, then come back.', true); return; }
    document.getElementById('showall').addEventListener('change', draw);
    try{ var d=await api('GET','/api/admin/access-requests?status=all'); ALL=d.requests||[]; draw(); }
    catch(e){ setStatus('Could not load (admin only): '+e.message, true); }
  })();
})();
</script>
</body></html>`;

/* KADE Aug 9 2026 — MORNING BRIEF SETTINGS (her spec, same evening she gave
 * it): per-account, plain and listenable. Runs on /api/brief (JWT), which
 * proxies the bridge server-side — the page never sees a secret. Listen
 * plays today's brief through the site's own TTS lane (same-origin), so
 * ears-first users get the brief the way they get everything else. */
const briefHtml = `<!doctype html><html lang="en"><head><title>Morning Brief — Kade-AI</title>${SHARED_HEAD}
<style>
  form.prefs label.row { display:flex; align-items:center; gap:.6rem; margin:.55rem 0; font-size:1.02rem; }
  form.prefs input[type=checkbox] { width:1.35rem; height:1.35rem; }
  form.prefs input[type=time], form.prefs input[type=text] { font-size:1rem; padding:.5rem .6rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; }
  @media (prefers-color-scheme: dark){ form.prefs input[type=time], form.prefs input[type=text]{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  .pickbtn { display:inline-block; font-size:1.05rem; font-weight:700; padding:.8rem 1.4rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; }
  .pickbtn:focus-visible, button.small:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  button.small { font-size:.95rem; padding:.5rem .9rem; border-radius:9px; border:1px solid #b9bfc9; background:transparent; color:inherit; cursor:pointer; }
  .brieftext { font-size:1.05rem; line-height:1.5; }
</style>
</head><body>
<a class="back" href="/you">&larr; Back</a>
<h1>Morning Brief</h1>
<p class="muted">One short push a day, written fresh by your character: your town's weather, one worthwhile headline, and a nod to your day ahead. It goes only to your own phone, and only if you turn it on.</p>
<div id="status" class="status" role="status" aria-live="polite">Loading your settings&hellip;</div>

<section class="card" id="todaySec" style="display:none;" aria-label="Today's brief">
  <h2>Today's brief</h2>
  <p class="brieftext" id="todayText"></p>
  <div style="display:flex; gap:.8rem; margin-top:.6rem;">
    <button class="small" type="button" id="listenBtn">Listen</button>
  </div>
</section>

<section class="card" aria-label="Brief settings">
  <h2>Your settings</h2>
  <div id="linkNote" class="muted" style="display:none;">To actually receive the push, open the Kade-AI app on your phone once while signed in &mdash; that links your phone. Your settings save fine either way.</div>
  <form class="prefs" id="prefsForm">
    <label class="row"><input type="checkbox" id="enabled"> <span>Send me a morning brief</span></label>
    <label class="row" for="time"><span>At what time (Central)</span> <input type="time" id="time" value="09:00"></label>
    <fieldset style="border:0; padding:0; margin:.6rem 0;">
      <legend style="font-weight:600; margin-bottom:.2rem;">What goes in it</legend>
      <label class="row"><input type="checkbox" id="itemWeather" checked> <span>My weather</span></label>
      <label class="row"><input type="checkbox" id="itemNews" checked> <span>One good headline</span></label>
      <label class="row"><input type="checkbox" id="itemDayAhead" checked> <span>My day ahead (from what my character knows)</span></label>
    </fieldset>
    <label class="row" for="location" style="align-items:flex-start; flex-direction:column; gap:.3rem;"><span>My town (for the weather)</span> <input type="text" id="location" placeholder="Highlandville, Missouri" maxlength="80" style="width:100%;"></label>
    <div style="display:flex; gap:.8rem; margin-top:1rem; flex-wrap:wrap;">
      <button class="pickbtn" type="submit" id="saveBtn">Save</button>
      <button class="small" type="button" id="testBtn">Send me one now</button>
    </div>
  </form>
</section>
<footer class="muted">&mdash; Kade-AI</footer>
<script>
(function(){
  var TOKEN=null, today=null, audio=null;
  var statusEl=document.getElementById('status');
  function setStatus(t,isErr){ statusEl.textContent=t; statusEl.className='status'+(isErr?' err':''); }
  async function getToken(){ try{ var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include'}); if(!r.ok) return null; var j=await r.json(); return j&&j.token||null; }catch(e){ return null; } }
  async function api(method, path, body){ var r=await fetch(path,{method:method,headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined}); if(!r.ok){ var t=await r.text(); var msg=t; try{ msg=JSON.parse(t).error||t; }catch(e){} throw new Error(msg); } return r.json(); }

  function fillForm(d){
    var p=d.prefs||{};
    document.getElementById('enabled').checked = !!p.enabled;
    if(p.time) document.getElementById('time').value = p.time;
    var it=p.items||{};
    document.getElementById('itemWeather').checked = it.weather!==false;
    document.getElementById('itemNews').checked = it.news!==false;
    document.getElementById('itemDayAhead').checked = it.dayAhead!==false;
    document.getElementById('location').value = p.location||'';
    document.getElementById('linkNote').style.display = d.linked ? 'none' : '';
    today = d.lastBrief||null;
    if(today && today.text){
      document.getElementById('todayText').textContent = today.text;
      document.getElementById('todaySec').style.display='';
    }
  }

  function collect(){
    return {
      enabled: document.getElementById('enabled').checked,
      time: document.getElementById('time').value || '09:00',
      items: {
        weather: document.getElementById('itemWeather').checked,
        news: document.getElementById('itemNews').checked,
        dayAhead: document.getElementById('itemDayAhead').checked
      },
      location: (document.getElementById('location').value||'').trim()
    };
  }

  document.getElementById('prefsForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    var btn=document.getElementById('saveBtn'); btn.disabled=true;
    try{ var d=await api('POST','/api/brief',collect()); fillForm({prefs:d.prefs,linked:d.linked,lastBrief:today}); setStatus(d.prefs.enabled ? 'Saved. Your brief arrives daily at '+d.prefs.time+' Central.' : 'Saved. The brief is off.'); }
    catch(e){ setStatus('Could not save: '+e.message, true); }
    btn.disabled=false;
  });

  document.getElementById('testBtn').addEventListener('click', async function(){
    var btn=this; btn.disabled=true;
    setStatus('Writing your brief now — this takes a few seconds…');
    try{
      var d=await api('POST','/api/brief/fire');
      if(d.ok){
        today={text:d.generated};
        document.getElementById('todayText').textContent=d.generated;
        document.getElementById('todaySec').style.display='';
        var sent=d.delivery&&d.delivery.sent;
        setStatus(sent ? 'Sent to your phone — and it’s below to read or listen.' : 'Written (below) — but no linked phone to push it to yet. Open the app on your phone once to link.');
      } else { setStatus('Could not send: '+(d.error||'unknown'), true); }
    }catch(e){ setStatus('Could not send: '+e.message, true); }
    btn.disabled=false;
  });

  document.getElementById('listenBtn').addEventListener('click', async function(){
    if(!today || !today.text){ setStatus('Nothing to listen to yet today.', true); return; }
    var btn=this;
    if(audio){ audio.pause(); audio=null; btn.textContent='Listen'; setStatus('Stopped.'); return; }
    btn.disabled=true; setStatus('Fetching the voice…');
    try{
      var r=await fetch('/api/files/speech/tts',{method:'POST',headers:{Authorization:'Bearer '+TOKEN,'Content-Type':'application/json'},body:JSON.stringify({input:today.text,voice:'Voice 68'})});
      if(!r.ok) throw new Error('voice service answered '+r.status);
      var blob=await r.blob();
      audio=new Audio(URL.createObjectURL(blob));
      audio.addEventListener('ended', function(){ audio=null; btn.textContent='Listen'; setStatus('Done.'); });
      await audio.play();
      btn.textContent='Stop';
      setStatus('Playing.');
    }catch(e){ setStatus('Could not play it: '+e.message, true); }
    btn.disabled=false;
  });

  (async function init(){
    TOKEN=await getToken();
    if(!TOKEN){ setStatus('Please sign in on the main site first, then come back to this page.', true); return; }
    try{ fillForm(await api('GET','/api/brief')); setStatus('Ready.'); }
    catch(e){ setStatus('Could not load your settings just now: '+e.message, true); }
  })();
})();
</script>
</body></html>`;

/* KADE Aug 8 2026 — THE WORLD CLIENT (her correction made real): a direct,
 * no-LLM surface for the city. Type n/e/w/s at telnet speed; every engine
 * event carries a KIND, and kinds drive SOUND — the BASSLINE law, her own:
 * "the screen reader announces but doesn't play; earcons carry the gameplay."
 * Synth earcon defaults ship tonight so the world already talks in sound;
 * every one of them is overridable by HER designed audio via SOUND_URLS —
 * hand Kade a file per kind and it replaces the synth voice of the world.
 * Deliberately its OWN surface — not an agent chat, not the platform's face:
 * a doorway page. Ambience per district, off by default, remembered. */
const worldHtml = `<!doctype html><html lang="en"><head><title>Reverie</title>${SHARED_HEAD}<link rel="stylesheet" href="/assets/reverie/room.css?v=299">
<style>
  /* ── REVERIE CLIENT (Sep 6 2026) ─────────────────────────────────────────
   * Two audiences, one page. For a screen reader: a single live log that says
   * everything, big labelled buttons for everything, nothing that needs a
   * mouse, nothing decorative in the tree. For eyes: a scene that changes
   * color and weather by ward, meters that fill, chips that glow. The picture
   * is aria-hidden top to bottom; the words carry the game.                 */
  :root {
    --ink: #16181d; --paper: #f4f2ee; --card: #ffffff; --line: #e1ddd5; --muted: #6b6f78;
    --accent: #1f7a49; --accent-ink: #fff; --focus: #ffbf47; --danger: #b3261e;
    --w1: #6f5aa8; --w2: #2d2545; --glow: #ffd27a; /* ward palette, swapped by data-ward */
    --sky: linear-gradient(180deg, #6f5aa8 0%, #2d2545 100%);
  }
  @media (prefers-color-scheme: dark) {
    :root { --ink: #e9e7e2; --paper: #131418; --card: #1c1e24; --line: #2b2e36; --muted: #a0a4ad; }
  }
  body { max-width: 1100px; padding-left: .8rem; padding-right: .8rem; background: var(--paper); color: var(--ink); }
  /* ward palettes */
  [data-ward="gate"]       { --w1: #6f5aa8; --w2: #2d2545; --glow: #ffd27a; }
  [data-ward="bellward"]   { --w1: #c9a35e; --w2: #4a3b22; --glow: #fff1c4; }
  [data-ward="hook"]       { --w1: #2f6f8f; --w2: #14303f; --glow: #b8e2ff; }
  [data-ward="tanglefoot"] { --w1: #b83a8a; --w2: #1a0b1f; --glow: #ff7ad9; }
  [data-ward="patch"]      { --w1: #c96a3b; --w2: #4b2a1a; --glow: #ffd9a8; }
  [data-ward="millrace"]   { --w1: #7a6a5a; --w2: #2e2a26; --glow: #ffb26b; }
  [data-ward="sweetwater"] { --w1: #4e9a6a; --w2: #1f4a33; --glow: #d8ffe3; }
  [data-ward="fairlawn"]   { --w1: #7fb8a4; --w2: #2f5a52; --glow: #ffffff; }
  [data-ward="longacre"]   { --w1: #d3a24a; --w2: #4a3a1e; --glow: #fff0b3; }
  [data-ward="gravewalk"]  { --w1: #5b5e6a; --w2: #17181d; --glow: #cfd6ff; }

  header.top { display: flex; align-items: center; justify-content: space-between; gap: .6rem; flex-wrap: wrap; margin-bottom: .5rem; }
  header.top h1 { font-size: 1.35rem; margin: 0; letter-spacing: .02em; }
  header.top .meta { font-size: .95rem; color: var(--muted); display: flex; gap: .8rem; flex-wrap: wrap; align-items: center; }
  header.top .meta b { color: var(--ink); font-weight: 600; }
  .pill { display: inline-block; padding: .15rem .55rem; border-radius: 999px; background: var(--card); border: 1px solid var(--line); font-size: .85rem; }

  .layout { display: grid; grid-template-columns: minmax(0, 1fr); gap: .8rem; }
  .col-left, .col-right { min-width: 0; }
  @media (min-width: 900px) { .layout { grid-template-columns: minmax(0, 1.35fr) minmax(0, 1fr); align-items: start; } }
  .world-shortcuts { display: flex; flex-wrap: wrap; gap: .4rem 1rem; margin-bottom: .6rem; }
  .world-shortcuts a { min-height: 44px; display: inline-flex; align-items: center; }
  .chip, .choice, .btn, .pill { max-width: 100%; overflow-wrap: anywhere; }
  .chip { text-align: left; }
  #commandStatus { min-height: 1.5em; margin: .25rem 0; }

  /* scene */
  .scene { position: relative; border-radius: 18px; overflow: hidden; border: 1px solid var(--line); background: var(--card); min-height: 150px; }
  .scene .art { position: absolute; inset: 0; background: linear-gradient(180deg, var(--w1) 0%, var(--w2) 100%); opacity: .95; transition: background 1.2s ease; }
  .scene .art .sun { position: absolute; width: 140px; height: 140px; border-radius: 50%; right: 8%; top: -40px; background: radial-gradient(circle, var(--glow) 0%, transparent 70%); opacity: .7; filter: blur(4px); animation: breathe 9s ease-in-out infinite; }
  .scene .art .sky2 { position: absolute; inset: 0; background: radial-gradient(ellipse at 20% 110%, rgba(255,255,255,.18), transparent 60%); }
  .scene .art .skyline { position: absolute; left: 0; right: 0; bottom: 0; height: 46%; background: var(--w2); clip-path: polygon(0 100%, 0 60%, 6% 60%, 6% 40%, 12% 40%, 12% 55%, 20% 55%, 20% 30%, 27% 30%, 27% 50%, 35% 50%, 35% 62%, 43% 62%, 43% 35%, 50% 35%, 50% 45%, 58% 45%, 58% 25%, 64% 25%, 64% 52%, 72% 52%, 72% 38%, 80% 38%, 80% 58%, 88% 58%, 88% 44%, 95% 44%, 95% 63%, 100% 63%, 100% 100%); opacity: .85; }
  .scene .art .water { position: absolute; left: -10%; right: -10%; bottom: -6px; height: 22%; background: repeating-linear-gradient(90deg, rgba(255,255,255,.10) 0 18px, transparent 18px 36px); opacity: 0; animation: drift 12s linear infinite; }
  .scene[data-water="1"] .art .water { opacity: .6; }
  .scene .art .lantern { position: absolute; bottom: 44%; width: 10px; height: 10px; border-radius: 50%; background: var(--glow); box-shadow: 0 0 18px 6px var(--glow); opacity: .0; animation: flicker 3.4s ease-in-out infinite; }
  .scene[data-dark="1"] .art .lantern { opacity: .9; }
  .scene .art .lantern.l1 { left: 12%; } .scene .art .lantern.l2 { left: 47%; animation-delay: 1.1s; } .scene .art .lantern.l3 { left: 78%; animation-delay: 2.2s; }
  .scene[data-dark="1"] .art { filter: brightness(.55) saturate(.8); }
  .scene[data-dark="1"] .art .sun { opacity: .25; }
  .scene .wx { position: absolute; inset: 0; pointer-events: none; opacity: 0; transition: opacity 1s; }
  .scene[data-wx="rain"] .wx, .scene[data-wx="storm"] .wx { opacity: .55; background: repeating-linear-gradient(105deg, transparent 0 14px, rgba(255,255,255,.35) 14px 15px); animation: rain .55s linear infinite; }
  .scene[data-wx="snow"] .wx { opacity: .8; background-image: radial-gradient(rgba(255,255,255,.9) 1.4px, transparent 1.6px), radial-gradient(rgba(255,255,255,.7) 1px, transparent 1.2px); background-size: 46px 46px, 29px 29px; animation: snow 9s linear infinite; }
  .scene[data-wx="fog"] .wx { opacity: .7; background: linear-gradient(180deg, rgba(220,220,230,.55), rgba(220,220,230,.15)); }
  .scene[data-wx="overcast"] .art { filter: saturate(.6) brightness(.85); }
  .scene[data-wx="heat"] .art { filter: saturate(1.3) contrast(1.05); }
  .scene .text { position: relative; padding: 1rem 1.1rem 1.1rem; color: #fff; text-shadow: 0 1px 2px rgba(0,0,0,.55); background: linear-gradient(180deg, rgba(0,0,0,.05), rgba(0,0,0,.55)); min-height: 150px; display: flex; flex-direction: column; justify-content: flex-end; }
  .scene .text h2 { margin: 0 0 .3rem; font-size: 1.5rem; }
  .scene .text p { margin: 0; font-size: 1.02rem; line-height: 1.5; max-width: 60ch; }
  .scene .text .ward { font-size: .85rem; opacity: .9; text-transform: uppercase; letter-spacing: .12em; margin-bottom: .2rem; }
  @keyframes breathe { 0%,100% { transform: scale(1); } 50% { transform: scale(1.12); } }
  @keyframes drift { from { transform: translateX(0); } to { transform: translateX(36px); } }
  @keyframes flicker { 0%,100% { opacity: .85; } 50% { opacity: .55; } }
  @keyframes rain { from { background-position: 0 0; } to { background-position: -8px 40px; } }
  @keyframes snow { from { background-position: 0 0, 0 0; } to { background-position: 20px 46px, -10px 29px; } }
  @media (prefers-reduced-motion: reduce) { .scene * { animation: none !important; } }

  /* chips (people, things, actions) */
  .chips { display: flex; flex-wrap: wrap; gap: .45rem; margin: .5rem 0 0; }
  .chip { border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 999px; padding: .55rem .9rem; font-size: .98rem; cursor: pointer; min-height: 44px; display: inline-flex; align-items: center; gap: .35rem; }
  .chip:hover { border-color: var(--accent); }
  .chip:focus-visible, .btn:focus-visible, .cmd input:focus-visible, .compass button:focus-visible, .choice:focus-visible { outline: 3px solid var(--focus); outline-offset: 2px; }
  .chip.person { border-color: #8aa0c8; }
  .chip.person.citizen { border-color: #c0a06a; } .chip.person.player { border-color: #6aa0e0; font-weight: 600; } .chip.person.stray, .chip.person.pet { border-color: #8bb98b; } .chip.person.child { border-color: #e0a0c0; }
  .chip.thing { border-style: dashed; }
  .chip.act { background: color-mix(in srgb, var(--accent) 12%, var(--card)); border-color: color-mix(in srgb, var(--accent) 45%, var(--line)); }
  .chip.act.move { background: color-mix(in srgb, #4d6fb8 14%, var(--card)); border-color: #4d6fb8; }
  .chip.act.self { background: var(--card); }
  .section { background: var(--card); border: 1px solid var(--line); border-radius: 16px; padding: .8rem .95rem; }
  .section h3 { margin: 0 0 .35rem; font-size: .8rem; text-transform: uppercase; letter-spacing: .12em; color: var(--muted); }

  /* log */
  #log { min-height: 34vh; max-height: 52vh; overflow-y: auto; padding: .8rem 1rem; border-radius: 16px; background: var(--card); border: 1px solid var(--line); font-size: 1.02rem; line-height: 1.55; scroll-behavior: smooth; }
  @media (min-width: 900px) { #log { min-height: 40vh; max-height: 60vh; } }
  #log p { margin: .4rem 0; }
  #log p.you { color: var(--muted); font-style: italic; }
  #log p.you::before { content: "› "; }
  #log p.room { font-weight: 600; }
  #log p { overflow-wrap: anywhere; }
  #log p.live { border-left: 3px solid var(--w1); padding-left: .55rem; }
  #log p.err { color: var(--danger); }
  #log p.system { color: var(--muted); }
  #log p.prompt { font-weight: 600; font-size: 1.08rem; }

  /* choices */
  #choices { display: grid; gap: .45rem; margin-top: .6rem; }
  .choice { text-align: left; border: 1px solid var(--line); background: var(--card); color: var(--ink); border-radius: 12px; padding: .8rem 1rem; font-size: 1.02rem; cursor: pointer; min-height: 48px; }
  .choice:hover { border-color: var(--accent); }

  /* compass */
  .compass { display: grid; grid-template-columns: repeat(3, 1fr); gap: .4rem; max-width: 300px; margin: .4rem auto 0; }
  .compass button { min-height: 52px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); font-size: 1rem; font-weight: 600; cursor: pointer; }
  .compass button:disabled { opacity: .28; cursor: default; }
  .compass button.center { background: color-mix(in srgb, var(--w1) 25%, var(--card)); border-color: var(--w1); }
  .compass small { display: block; font-weight: 400; font-size: .72rem; color: var(--muted); max-width: 90px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; margin: 0 auto; }
  .vert { display: flex; gap: .4rem; justify-content: center; margin-top: .4rem; flex-wrap: wrap; }
  .vert button { min-height: 44px; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); padding: 0 .9rem; font-weight: 600; cursor: pointer; }
  .vert button:disabled { opacity: .28; }

  /* command bar */
  form.cmd { display: flex; gap: .45rem; margin-top: .6rem; position: sticky; bottom: calc(62px + env(safe-area-inset-bottom, 0px)); /* clears the site tab bar */ background: var(--paper); padding: .35rem 0; z-index: 3; }
  form.cmd input { flex: 1; min-width: 0; width: 100%; font-size: 1.05rem; padding: .8rem .9rem; border-radius: 12px; border: 1px solid var(--line); background: var(--card); color: var(--ink); min-height: 48px; }
  @media (max-width: 420px) { form.cmd { flex-wrap: wrap; position: static; } form.cmd input { flex-basis: 100%; } }
  @media (prefers-reduced-motion: reduce) { #log { scroll-behavior: auto; } .scene *, .meter .bar i, .btn.mic { animation: none !important; transition: none !important; } }
  .scene .text { background: rgba(0,0,0,.72); }
  .btn { font-size: 1rem; font-weight: 700; padding: 0 1rem; border-radius: 12px; border: 0; background: var(--accent); color: var(--accent-ink); cursor: pointer; min-height: 48px; min-width: 48px; }
  .btn.ghost { background: var(--card); color: var(--ink); border: 1px solid var(--line); font-weight: 600; }
  .btn.mic[aria-pressed="true"] { background: var(--danger); color: #fff; animation: pulse 1.2s ease-in-out infinite; }
  @keyframes pulse { 0%,100% { box-shadow: 0 0 0 0 rgba(179,38,30,.5); } 50% { box-shadow: 0 0 0 8px rgba(179,38,30,0); } }

  /* meters */
  .meters { display: grid; gap: .45rem; }
  .meter { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); align-items: center; gap: .25rem .5rem; font-size: .95rem; overflow-wrap: anywhere; }
  .meter .bar { grid-column: 1 / -1; grid-row: 2; }
  .meter .word { grid-column: 2; grid-row: 1; }
  .meter .bar { height: 12px; border-radius: 999px; background: var(--line); overflow: hidden; }
  .meter .bar i { display: block; height: 100%; width: 0; background: var(--accent); border-radius: 999px; transition: width .8s ease, background .8s; }
  .meter .bar i.low { background: #d98c2b; } .meter .bar i.bad { background: var(--danger); }
  .meter .word { color: var(--muted); font-size: .85rem; text-align: right; }
  .mood { font-size: 1.05rem; margin: .2rem 0 .5rem; }
  .wants { margin-top: .7rem; padding-top: .6rem; border-top: 1px solid var(--line); }
  .wants h3 { margin-bottom: .2rem; }
  .chip.want { background: color-mix(in srgb, #d6ae54 14%, var(--card)); border-color: color-mix(in srgb, #d6ae54 55%, var(--line)); }
  .chip.want.done { opacity: .62; text-decoration: line-through; }
  #goalLine { margin: .45rem 0 0; font-size: .92rem; }
  .kv { display: flex; flex-wrap: wrap; gap: .4rem .9rem; font-size: .92rem; color: var(--muted); margin-top: .5rem; }
  .kv b { color: var(--ink); font-weight: 600; }

  .toolbar { display: flex; flex-wrap: wrap; gap: .45rem; margin-top: .5rem; align-items: center; }
  .toolbar label { font-size: .9rem; display: inline-flex; gap: .35rem; align-items: center; }
  .toolbar input[type=range] { width: 90px; }
  .sr-only { position: absolute; left: -9999px; width: 1px; height: 1px; overflow: hidden; }
  details.settings summary { cursor: pointer; font-weight: 600; min-height: 44px; display: flex; align-items: center; }
  .hidden { display: none !important; }
  footer.muted { margin-top: 1rem; font-size: .85rem; }
</style>
</head><body>
<header class="top">
  <div>
    <a class="back" href="/you" aria-label="Back to Kade-AI">&larr; Back</a>
    <h1>Reverie</h1>
  </div>
  <div class="meta" id="meta" aria-live="off">
    <span class="pill" id="m-name">—</span>
    <span class="pill" id="m-ward">—</span>
    <span class="pill" id="m-clock">—</span>
    <span class="pill" id="m-coin">—</span>
    <span class="pill" id="m-live" title="Live connection">…</span>
  </div>
</header>

<nav class="world-shortcuts" aria-label="World shortcuts"><a href="#cmdInput">Command</a><a href="#moveBox">Move</a><a href="#hangoutPanel" onclick="var b=document.getElementById('hereActs').querySelector('button[data-key=&quot;hangout&quot;]');if(b)b.click();return false">Hangout</a><a href="#hudBox">Your status</a><a href="#log">World log</a><a href="/help/world">Help</a></nav>
<main class="layout">
  <div class="col-left">
    <section class="section" id="guidePanel" aria-labelledby="guideHeading" hidden>
      <h2 id="guideHeading">Make a day of it</h2>
      <p id="guideProgress">Find somewhere to go and something to do. Your progress is saved.</p>
      <div class="chips" role="group" aria-label="Town guide and notebook">
        <button type="button" class="chip" id="guideOpen" data-guide-command="town">Town guide</button>
        <button type="button" class="chip" data-guide-command="canal trail">Free canal trail</button>
        <button type="button" class="chip" data-guide-command="notebook">My notebook</button>
        <button type="button" class="chip" id="savedRoute" data-guide-command="route" hidden>My walking route</button>
      </div>
      <section id="routePanel" aria-labelledby="routeTitle" hidden>
        <h3 id="routeTitle" tabindex="-1">My walking route</h3>
        <p id="routeSummary"></p>
        <details><summary>Show the route</summary><p class="muted">Walking connections, in order. This is not a map to scale.</p><ol id="routeStops" aria-label="Walking route"></ol></details>
        <div class="chips"><button type="button" class="chip" data-guide-command="walk route">Continue route one step</button><button type="button" class="chip" id="closeRoute">Put the route card away</button></div>
      </section>
    </section>
    <section class="scene" id="scene" data-ward="gate" data-dark="0" data-wx="clear" data-water="0" aria-live="off">
      <div class="art" aria-hidden="true"><div class="sun"></div><div class="sky2"></div><div class="skyline"></div><div class="water"></div><span class="lantern l1"></span><span class="lantern l2"></span><span class="lantern l3"></span><div class="wx"></div></div>
      <div id="reverieIllustration" aria-hidden="true"></div><span id="sceneCaption" aria-hidden="true"></span>
      <details class="picture-controls"><summary>Picture controls</summary>
        <div class="toolbar" role="group" aria-label="Picture viewpoint">
          <button type="button" class="chip" id="viewLeft">Turn view left</button><button type="button" class="chip" id="viewRight">Turn view right</button>
          <button type="button" class="chip" id="viewNear">Zoom in</button><button type="button" class="chip" id="viewFar">Zoom out</button>
        </div><p class="muted" id="pictureStatus">Tap a figure to interact or a sign to travel. Tap your own figure to change your look. The same actions are in the buttons below.</p>
      </details>
      <div class="text">
        <div class="ward" id="s-ward">the Threshold</div>
        <h2 id="s-name">The Threshold Gate</h2>
        <p id="s-desc">Signing you in…</p>
      </div>
    </section>

    <nav class="section pocket-controls" id="pocketBox" aria-label="Quick world actions">
      <button type="button" class="chip" data-quick="wants">My wants</button>
      <button type="button" class="chip" data-quick="orient">Where am I?</button>
      <button type="button" class="chip" data-quick="places">Find a place</button>
      <button type="button" class="chip" data-quick="waterfront">River walk</button>
      <button type="button" class="chip" data-quick="forecast">Forecast</button>
      <button type="button" class="chip" data-quick="wardrobe">Dress up</button>
      <button type="button" class="chip" data-quick="home">Go home</button>
    </nav>
    <section class="section exploration" id="explorationPanel" aria-labelledby="explorationTitle" hidden>
      <h3 id="explorationTitle" tabindex="-1">Explore from here</h3>
      <p id="explorationSummary"></p>
      <div id="connectedExits" class="connected-exits" role="group" aria-label="Connected places"></div>
      <button type="button" class="chip" id="sayHere">Say something to the room</button>
    </section>

    <div class="section" id="hereBox" style="margin-top:.8rem">
      <h3 id="hereTitle">Here with you</h3>
      <div class="chips" id="people" role="group" aria-labelledby="hereTitle"></div>
      <div class="chips" id="things" role="group" aria-label="Things here"></div>
      <div class="chips" id="personMenu" role="group" aria-label="What to do with them" hidden></div>
    </div>

    <section class="section" id="hangoutPanel" aria-labelledby="hangoutTitle" hidden>
      <h3 id="hangoutTitle" tabindex="-1">Hangout</h3>
      <p id="hangoutSummary"></p><p id="hangoutGuests" class="muted"></p><p id="hangoutPrompt"></p>
      <div class="chips" id="hangoutActions" role="group" aria-label="Hangout choices"></div>
      <button type="button" class="chip" id="hangoutAdd">Add your own line · type or dictate</button>
      <details><summary>Shared moments</summary><ol id="hangoutMoments" tabindex="0" aria-label="Shared moments"></ol></details>
    </section>
    <div id="log" role="log" aria-live="polite" aria-relevant="additions" aria-label="The city" tabindex="0"></div>
    <button type="button" class="chip" id="latestBtn" hidden>Jump to latest</button>

    <div id="choicesBox" class="section hidden" style="margin-top:.8rem">
      <h3 id="choicesTitle">Choose</h3>
      <div id="choices" role="group" aria-labelledby="choicesTitle"></div>
    </div>

    <form class="cmd" id="cmdForm">
      <label for="cmdInput" class="sr-only">Command or answer</label>
      <input id="cmdInput" maxlength="2000" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="type, or tap a button" enterkeyhint="send" />
      <button type="button" class="btn ghost mic" id="micBtn" aria-pressed="false" aria-label="Dictate a command">🎤 Talk</button>
      <button type="submit" class="btn" aria-label="Send">Do</button>
    </form>
    <p id="commandStatus" hidden></p>
    <div class="section" id="radioBar" hidden style="margin-top:.8rem">
      <h3 id="radioTitle">On the radio</h3>
      <p id="radioNow" class="muted"></p>
      <div class="toolbar">
        <button type="button" class="chip" id="radioPlay">Play the radio</button>
        <button type="button" class="chip" id="radioStopBtn">Turn the radio down</button>
        <button type="button" class="chip" id="radioWords">Read the words</button>
      </div>
    </div>
  </div>

  <div class="col-right">
    <div class="section" id="moveBox" tabindex="-1">
      <h3>Move</h3>
      <div class="compass" id="compass" role="group" aria-label="Compass">
        <button type="button" data-dir="nw">NW<small></small></button>
        <button type="button" data-dir="n">N<small></small></button>
        <button type="button" data-dir="ne">NE<small></small></button>
        <button type="button" data-dir="w">W<small></small></button>
        <button type="button" class="center" id="lookBtn" aria-label="Look around">Look</button>
        <button type="button" data-dir="e">E<small></small></button>
        <button type="button" data-dir="sw">SW<small></small></button>
        <button type="button" data-dir="s">S<small></small></button>
        <button type="button" data-dir="se">SE<small></small></button>
      </div>
      <div class="vert" id="vert">
        <button type="button" data-dir="u">Up</button>
        <button type="button" data-dir="d">Down</button>
        <button type="button" data-dir="in">In</button>
        <button type="button" data-dir="out">Out</button>
      </div>
      <div class="chips" id="moveActs"></div>
    </div>

    <div class="section" id="actBox" style="margin-top:.8rem">
      <h3>Right here you can</h3>
      <div class="chips" id="hereActs"></div>
    </div>

    <div class="section" id="hudBox" style="margin-top:.8rem" tabindex="-1">
      <h3>You</h3>
      <div class="mood" id="mood">—</div>
      <div class="meters" id="meters"></div>
      <div class="wants" id="wantsBox" hidden>
        <h3 id="wantsTitle">Today you want</h3>
        <div class="chips" id="wantsList" role="group" aria-labelledby="wantsTitle"></div>
        <p class="muted" id="goalLine"></p>
      </div>
      <div class="kv" id="kv"></div>
      <div class="chips" id="selfActs" style="margin-top:.6rem"></div>
    </div>

    <details class="settings section" style="margin-top:.8rem">
      <summary>Sound &amp; settings</summary>
      <div class="toolbar">
        <button type="button" class="chip" id="sfxToggle" aria-pressed="true">Sounds: on</button>
        <button type="button" class="chip" id="ambToggle" aria-pressed="true">Ambience: on</button>
        <button type="button" class="chip" id="soundRetry" hidden>Resume sounds</button>
        <label>Sounds <input type="range" id="sfxVol" min="0" max="100" value="80" aria-label="Sound volume"></label>
        <label>Ambience <input type="range" id="ambVol" min="0" max="100" value="35" aria-label="Ambience volume"></label>
      </div>
      <div class="toolbar">
        <button type="button" class="chip" id="verboseToggle" aria-pressed="true">Read the room on every move: on</button>
        <button type="button" class="chip" id="liveToggle" aria-pressed="true">Hear the room live: on</button>
        <button type="button" class="chip" id="testSound">Test sound</button><button type="button" class="chip" id="illustrationToggle" aria-pressed="true">Room picture: on</button><button type="button" class="chip" id="motionToggle" aria-pressed="true">World motion: on</button><button type="button" class="chip" id="namesToggle" aria-pressed="true">Name tags: on</button><button type="button" class="chip" id="describePicture">Describe the picture</button><button type="button" class="chip" id="readingToggle" aria-pressed="false">Roomy text: off</button>
      </div>
      <p class="muted" style="font-size:.85rem;margin:.5rem 0 0">Everything on this page is a button or a line of text. Typing works everywhere buttons do. Numbers pick from a list. "help" any time; "what" says what you can do right here.</p>
    </details>
  </div>
</main>
<footer class="muted">Make yourself at home. &middot; <a href="/help/world">how Reverie works</a></footer>
<script src="/assets/reverie/exploration.js?v=296"></script>
<script src="/assets/reverie/guide.js?v=303"></script>
<script src="/assets/reverie/audio.js?v=299"></script>
<script src="/assets/reverie/room.js?v=296"></script>
<script type="module" src="/assets/reverie/stage.mjs?v=299"></script>
<script>
(function(){
  'use strict';
  var $ = function(id){ return document.getElementById(id); };
  var composeHangoutId = null;
  var TOKEN = null, hist = [], histIx = -1, live = false, streamAbort = null, lastRoom = null, MENU_FOR = null;
  var logEl = $('log'), input = $('cmdInput');
  var settings = { sfx: true, amb: true, sfxVol: .8, ambVol: .35, verbose: true, live: true };
  try { var s = JSON.parse(localStorage.getItem('reverie_settings') || '{}'); Object.assign(settings, s); } catch (e) {}
  function saveSettings(){ try { localStorage.setItem('reverie_settings', JSON.stringify(settings)); } catch (e) {} }

  /* ── SOUND ──────────────────────────────────────────────────────────────
   * Three tiers: her designed audio from the manifest (by exact id), the
   * house game sounds already on this site, then a synth earcon so no event
   * is ever silent. Ambience is a ward bed under a room tone, crossfaded. */
  var MANIFEST = { event: {}, room: {}, district: {} };
  var LOCAL = {
    coin: '/assets/sounds/coin_flip.mp3', card_deal: '/assets/sounds/card_deal.mp3', card_flip: '/assets/sounds/card_flip.mp3', chip_win: '/assets/sounds/chip_win.mp3',
    page_turn: '/assets/sounds/page_turn.mp3', levelup: '/assets/sounds/correct_ding.mp3', err: '/assets/sounds/wrong_buzz.mp3', locked: '/assets/sounds/wrong_buzz.mp3',
    'bowl.roll': '/assets/sounds/dice_roll.mp3', 'bowl.strike': '/assets/sounds/jackpot_win.mp3', 'bowl.spare': '/assets/sounds/correct_ding.mp3', 'bowl.gutter': '/assets/sounds/lose_trombone.mp3', 'bowl.pins': '/assets/sounds/battleship_boom.mp3', 'bowl.pins.reset': '/assets/sounds/chip_stack.mp3',
    'dart.hit': '/assets/sounds/bingo_pop.mp3', 'dart.miss': '/assets/sounds/dice_bad.mp3', knock: '/assets/sounds/card_slap.mp3', splash: '/assets/sounds/battleship_splash.mp3', water: '/assets/sounds/battleship_splash.mp3',
    fight: '/assets/sounds/battleship_boom.mp3', 'transit.cab': '/assets/sounds/call-connected.mp3', 'cer.fireworks.own': '/assets/sounds/win_fanfare.mp3', 'social.laugh': '/assets/sounds/bingo_pop.mp3'
  };
  var ALIAS = { 'transit.bike': 'move', 'transit.scooter': 'move', 'transit.car': 'move', furniture: 'take', eat: 'take', sleep: 'emote', cook: 'take', door: 'enter', radio: 'say', 'cer.bell.distant.ward': 'cer.bell.wronghour.single' };
  function ac(){ try { return window.ReverieAudio.context(); } catch (e) { return null; } }
  function tone(freq, dur, delay, type, gain){
    var ctx = ac(); if (!ctx) return;
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine'; o.frequency.value = freq;
    var t = ctx.currentTime + (delay || 0), v = (gain || .12) * settings.sfxVol;
    g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(Math.max(.0002, v), t + .012); g.gain.exponentialRampToValueAtTime(.0001, t + dur);
    o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + .05);
  }
  var SYNTH = {
    move: function(){ tone(150,.05,0,'square',.09); tone(130,.05,.09,'square',.08); },
    look: function(){ tone(520,.07,0,'sine',.07); },
    take: function(){ tone(330,.05,0,'triangle',.1); tone(540,.06,.05,'triangle',.1); },
    drop: function(){ tone(220,.05,0,'triangle',.1); tone(110,.09,.05,'triangle',.1); },
    say: function(){ tone(660,.06,0,'sine',.08); tone(880,.08,.07,'sine',.07); },
    emote: function(){ tone(440,.09,0,'sine',.08); },
    enter: function(){ tone(392,.06,0,'sine',.07); tone(494,.06,.06,'sine',.07); tone(587,.08,.12,'sine',.07); },
    leave: function(){ tone(587,.06,0,'sine',.07); tone(494,.06,.06,'sine',.07); tone(392,.08,.12,'sine',.06); },
    err: function(){ tone(110,.16,0,'sawtooth',.06); },
    system: function(){ tone(700,.05,0,'sine',.05); },
    coin: function(){ tone(1200,.05,0,'square',.06); tone(1600,.08,.06,'square',.05); },
    door: function(){ tone(180,.08,0,'square',.08); tone(240,.06,.1,'square',.06); },
    knock: function(){ tone(160,.05,0,'square',.1); tone(160,.05,.14,'square',.1); tone(160,.05,.28,'square',.1); },
    levelup: function(){ tone(523,.08,0,'sine',.09); tone(659,.08,.09,'sine',.09); tone(784,.14,.18,'sine',.09); },
    locked: function(){ tone(200,.1,0,'sawtooth',.05); tone(190,.12,.12,'sawtooth',.05); },
    knockback: function(){},
    mic_on: function(){ tone(880,.06,0,'sine',.08); tone(1320,.08,.07,'sine',.08); },
    mic_off: function(){ tone(1320,.06,0,'sine',.08); tone(880,.08,.07,'sine',.08); },
    live_on: function(){ tone(440,.05,0,'sine',.05); tone(660,.05,.06,'sine',.05); },
    /* Part 180 — the city clock and the sounds the wishlist still owes, so
     * nothing the engine names is ever silent (ui.*, door.*, city.*) */
    radio: function(){ noiseBurst(.22, 1800, .04); tone(880,.05,.14,'sine',.05); tone(1320,.07,.2,'sine',.04); },
    'city.gulls': function(){ [0,.17,.31,.5].forEach(function(t,i){ tone(1450+i*110,.09,t,'sawtooth',.025); tone(1900+i*70,.06,t+.05,'sawtooth',.018); }); },
    'city.whistle': function(){ tone(740,.9,0,'square',.045); tone(743,.9,0,'square',.03); },
    'city.ferry': function(){ tone(110,1.1,0,'sawtooth',.06); tone(165,1.1,0,'sawtooth',.04); tone(110,.9,1.4,'sawtooth',.05); },
    'city.taco': function(){ noiseBurst(.4, 900, .035); tone(330,.08,.25,'triangle',.05); tone(392,.08,.35,'triangle',.04); },
    'door.open': function(){ tone(180,.08,0,'square',.07); noiseBurst(.12, 2200, .03, .06); },
    'door.close': function(){ noiseBurst(.08, 1200, .04); tone(120,.09,.05,'square',.08); },
    'ui.ok': function(){ tone(660,.05,0,'sine',.07); tone(990,.07,.06,'sine',.06); },
    'ui.fail': function(){ tone(220,.09,0,'triangle',.06); tone(180,.12,.1,'triangle',.05); },
    'ui.coin.gain': function(){ tone(1200,.05,0,'square',.06); tone(1600,.08,.06,'square',.05); tone(2000,.1,.13,'square',.04); },
    'ui.roundtime.end': function(){ tone(520,.04,0,'sine',.05); tone(780,.05,.05,'sine',.05); },
    'social.sit': function(){ noiseBurst(.16, 600, .04); tone(140,.08,.08,'triangle',.05); },
    'social.stand': function(){ tone(140,.06,0,'triangle',.05); noiseBurst(.14, 700, .035, .05); },
    /* Part 296 */
    'ui.want.done': function(){ tone(784,.09,0,'sine',.08); tone(988,.09,.1,'sine',.08); tone(1175,.18,.2,'sine',.08); },
    'ui.goal.done': function(){ [523,659,784,1047,1319].forEach(function(f,i){ tone(f,.16,i*.11,'triangle',.08); }); tone(1047,.5,.62,'sine',.06); },
    'ui.reward': function(){ [1200,1500,1800,2250].forEach(function(f,i){ tone(f,.07,i*.06,'sine',.05); }); },
    'game.pinball.start': function(){ tone(660,.06,0,'square',.05); tone(880,.06,.08,'square',.05); tone(1320,.1,.16,'square',.05); },
    'game.pinball.bumper': function(){ [0,.12,.2,.34].forEach(function(t,i){ tone(1400 + i*120,.05,t,'square',.045); }); },
    'game.pinball.drain': function(){ tone(440,.12,0,'sawtooth',.04); tone(330,.12,.12,'sawtooth',.04); tone(220,.25,.24,'sawtooth',.04); },
    'game.pinball.jackpot': function(){ for (var i = 0; i < 8; i++) tone(880 + (i % 4) * 220, .07, i * .07, 'square', .05); },
    'game.skeeball.roll': function(){ noiseBurst(.7, 350, .06); tone(520,.08,.72,'triangle',.06); },
    'game.tickets': function(){ for (var i = 0; i < 6; i++) noiseBurst(.03, 3000, .03, i * .06); },
    'game.claw.motor': function(){ tone(95,.9,0,'sawtooth',.03); tone(101,.9,0,'sawtooth',.02); },
    'game.claw.win': function(){ tone(784,.1,0,'square',.05); tone(1047,.1,.1,'square',.05); tone(1568,.25,.2,'square',.05); },
    'game.claw.drop': function(){ tone(392,.14,0,'triangle',.05); tone(311,.22,.14,'triangle',.05); },
    'cer.bijou.projector': function(){ for (var i = 0; i < 10; i++) noiseBurst(.02, 2500, .03, i * .09); tone(60,.9,0,'sine',.03); },
    'obj.oven.door': function(){ tone(150,.25,0,'sawtooth',.03); noiseBurst(.2, 900, .03, .1); },
    'obj.water.laps': function(){ for (var i = 0; i < 4; i++) noiseBurst(.18, 700, .045, i * .35); },
    'obj.water.splash.big': function(){ noiseBurst(.6, 600, .09); noiseBurst(.4, 1800, .05, .1); },
    'obj.water.bubbles': function(){ for (var i = 0; i < 7; i++) tone(300 + Math.random() * 500, .05, i * .09, 'sine', .03); },
    'obj.sauna.steam': function(){ noiseBurst(.9, 4000, .05); },
    'obj.brush.stroke': function(){ noiseBurst(.25, 1400, .04); noiseBurst(.25, 1200, .035, .3); },
    'obj.charcoal.scratch': function(){ for (var i = 0; i < 5; i++) noiseBurst(.06, 3200, .03, i * .08); },
    'work.hammer.build': function(){ [0,.3,.6,1.1,1.4].forEach(function(t){ tone(180,.06,t,'square',.08); noiseBurst(.05, 1800, .05, t); }); },
    'obj.paint.roller': function(){ noiseBurst(.8, 500, .05); },
    'obj.jukebox.play': function(){ noiseBurst(.15, 2200, .03); [392,494,587,784].forEach(function(f,i){ tone(f,.18,.25 + i*.2,'triangle',.05); }); },
    'obj.telescope.turn': function(){ noiseBurst(.2, 2600, .025); tone(1760,.2,.2,'sine',.02); },
    'obj.hammock.creak': function(){ tone(210,.3,0,'sawtooth',.02); tone(190,.3,.5,'sawtooth',.02); },
    'obj.lamp.hum': function(){ tone(60,.8,0,'sine',.03); tone(120,.8,0,'sine',.015); }
  };
  var LAST_PLAY = {};
  function fileFor(kind){ return MANIFEST.event[kind] || LOCAL[kind] || null; }
  function playUrl(url){
    try {
      /* Part 180: the same cue twice inside a third of a second is one cue */
      var now = Date.now(); if (LAST_PLAY[url] && now - LAST_PLAY[url] < 300) return; LAST_PLAY[url] = now;
      window.ReverieAudio.play(url, settings.sfxVol, function(){ return settings.sfx && !document.hidden; });
    } catch (e) {}
  }
  function noiseBurst(dur, cutoff, gain, delay){
    var ctx = ac(); if (!ctx) return;
    var length = Math.floor(ctx.sampleRate * dur), buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
    for (var j = 0; j < length; j++) data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (length * .35));
    var source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), g = ctx.createGain();
    source.buffer = buffer; filter.type = 'bandpass'; filter.frequency.value = cutoff; filter.Q.value = .7;
    g.gain.value = (gain || .05) * settings.sfxVol;
    source.connect(filter); filter.connect(g); g.connect(ctx.destination); source.start(ctx.currentTime + (delay || 0));
    source.onended = function(){ source.disconnect(); filter.disconnect(); g.disconnect(); };
  }
  function playKind(k){
    if (!settings.sfx || !k) return;
    var url = fileFor(k);
    if (url) return playUrl(url);
    var al = ALIAS[k]; if (al) { url = fileFor(al); if (url) return playUrl(url); k = al; }
    if (k.indexOf('move.step.') === 0) return surfaceSteps(k);
    var fn = SYNTH[k]
      || (k.indexOf('social.sit') === 0 ? SYNTH['social.sit'] : k.indexOf('social.stand') === 0 ? SYNTH['social.stand'] : null)
      || (k.indexOf('door.open') === 0 ? SYNTH['door.open'] : k.indexOf('door.close') === 0 ? SYNTH['door.close'] : k.indexOf('door.') === 0 ? SYNTH.door : null)
      || (k.indexOf('ui.enter') === 0 ? SYNTH.enter : k.indexOf('ui.leave') === 0 ? SYNTH.leave : k.indexOf('ui.coin') === 0 ? SYNTH['ui.coin.gain'] : k.indexOf('ui.') === 0 ? SYNTH.system : null)
      || (k.indexOf('social.') === 0 ? SYNTH.emote : k.indexOf('life.') === 0 ? SYNTH.emote : k.indexOf('transit.') === 0 ? SYNTH.move : null)
      || (k.indexOf('obj.') === 0 || k.indexOf('work.') === 0 ? SYNTH.take : k.indexOf('cer.') === 0 ? SYNTH.enter : k.indexOf('city.') === 0 ? SYNTH.emote : k.indexOf('weather.') === 0 ? SYNTH.emote : null);
    if (fn) fn();
  }
  /* Part 180: at most four cues a turn, no duplicates, spaced so they read
   * as separate things, with the ambience dipping under the burst. */
  function playKinds(kinds){
    var seen = {};
    var list = (kinds || []).filter(function(k){ if (!k || seen[k]) return false; seen[k] = 1; return true; }).slice(0, 4);
    if (list.length > 1) duck(700 + list.length * 220);
    list.forEach(function(k, i){ setTimeout(function(){ playKind(k); }, i * 220); });
  }
  function duck(ms){
    if (!amb.bed && !amb.tone && !amb.weather) return;
    if (amb.bed) fadeTo(amb.bed, amb.bed.volume * .45, 150);
    if (amb.tone) fadeTo(amb.tone, amb.tone.volume * .45, 150);
    if (amb.weather) fadeTo(amb.weather, amb.weather.volume * .45, 150);
    clearTimeout(amb.duckTimer); amb.duckTimer = setTimeout(applyVolumes, ms);
  }
  function surfaceSteps(kind){
    var ctx = ac(); if (!ctx) return;
    var soft = /carpet|grass|mud/.test(kind), metal = /metal/.test(kind), wet = /wet|mud/.test(kind);
    for (var i = 0; i < 2; i++) {
      var length = Math.floor(ctx.sampleRate * (wet ? .22 : .13)), buffer = ctx.createBuffer(1, length, ctx.sampleRate), data = buffer.getChannelData(0);
      for (var j = 0; j < length; j++) data[j] = (Math.random() * 2 - 1) * Math.exp(-j / (length * .2));
      var source = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      source.buffer = buffer; filter.type = 'lowpass'; filter.frequency.value = soft ? 480 : metal ? 3400 : 1500;
      gain.gain.value = settings.sfxVol * (soft ? .12 : .18);
      source.connect(filter); filter.connect(gain); gain.connect(ctx.destination); source.start(ctx.currentTime + i * .38);
      source.onended = (function(s, f, g){ return function(){ s.disconnect(); f.disconnect(); g.disconnect(); }; })(source, filter, gain);
    }
  }

  /* THE RADIO (Part 180): the Band's block is a real recording now. One
   * plays at a time, the ambience drops under it, and the words are one
   * button away for anybody who would rather read than listen. */
  var radio = { el: null, now: null };
  function playRadio(r){
    stopRadio(true);
    if (!r || !r.url) return;
    var a = new Audio(r.url); a.preload = 'auto'; a.volume = Math.min(1, settings.sfxVol);
    radio.el = a; radio.now = r;
    $('radioNow').textContent = r.program + ' with ' + r.host + ': “' + r.title + '” — about ' + r.seconds + ' seconds' + (r.fresh ? '' : ' (from earlier; a new block is being written)') + '.';
    $('radioBar').hidden = false;
    a.onended = function(){ radio.el = null; applyVolumes(); addLine('The block ends. The Band goes to a song.', 'live'); };
    a.onplay = function(){ applyVolumes(); };
    var p = a.play(); if (p && p.catch) p.catch(function(){ addLine('The radio needs a tap first — press "Play the radio".', 'system'); });
  }
  function stopRadio(quiet){
    if (radio.el) { try { radio.el.pause(); } catch (e) {} radio.el = null; }
    if (!quiet) { $('radioBar').hidden = true; radio.now = null; }
    applyVolumes();
  }
  (document.readyState === 'loading' ? function(f){ document.addEventListener('DOMContentLoaded', f); } : function(f){ f(); })(function(){
    $('radioPlay').addEventListener('click', function(){ unlock(); if (radio.el) { var p = radio.el.play(); if (p && p.catch) p.catch(function(){}); } else if (radio.now) playRadio(radio.now); });
    $('radioStopBtn').addEventListener('click', function(){ stopRadio(); addLine('You turn the dial down.', 'system'); });
    $('radioWords').addEventListener('click', function(){ send('radio words'); });
  });

  /* ambience: bed (district) + tone (room), crossfaded */
  var amb = { bedUrl: null, bed: null, toneUrl: null, tone: null, weatherUrl: null, weather: null, drone: null };
  function fadeTo(a, target, ms, done){ if (!a) { if (done) done(); return; } clearInterval(a._fade); var start = a.volume, steps = 20, i = 0; a._fade = setInterval(function(){ i++; a.volume = Math.max(0, Math.min(1, start + (target - start) * (i / steps))); if (i >= steps) { clearInterval(a._fade); if (done) done(); } }, ms / steps); }
  function startLoop(url, vol){ var a = window.ReverieAudio.loop(url, 0); fadeTo(a, vol, 1400); return a; }
  function resumeLoop(a){ if (a && a.paused) a.play(); }
  function stopLoop(a){ if (!a) return; fadeTo(a, 0, 1000, function(){ try { a.pause(); } catch (e) {} }); }
  function drone(on){
    if (amb.drone) { try { amb.drone.g.gain.linearRampToValueAtTime(.0001, ac().currentTime + .6); amb.drone.o1.stop(ac().currentTime + .8); amb.drone.o2.stop(ac().currentTime + .8); } catch (e) {} amb.drone = null; }
    if (!on) return; var ctx = ac(); if (!ctx) return;
    var o1 = ctx.createOscillator(), o2 = ctx.createOscillator(), g = ctx.createGain(), f = ctx.createBiquadFilter();
    o1.frequency.value = 55; o2.frequency.value = 57.3; f.type = 'lowpass'; f.frequency.value = 160; g.gain.value = .0001;
    o1.connect(f); o2.connect(f); f.connect(g); g.connect(ctx.destination); o1.start(); o2.start();
    g.gain.linearRampToValueAtTime(.02 * settings.ambVol, ctx.currentTime + 1.5); amb.drone = { o1: o1, o2: o2, g: g };
  }
  function ambienceFor(roomId, district){
    if (!unlocked) return;
    if (!settings.amb || document.hidden) { stopLoop(amb.bed); stopLoop(amb.tone); stopLoop(amb.weather); amb.bed = amb.tone = amb.weather = null; amb.bedUrl = amb.toneUrl = amb.weatherUrl = null; drone(false); return; }
    var profile = lastRoom && lastRoom.roomId === roomId && lastRoom.sensory;
    var specific = profile && MANIFEST.event[profile.ambience];
    var bedUrl = specific || MANIFEST.district[district] || null, toneUrl = MANIFEST.room[roomId] || null;
    if (toneUrl === bedUrl) toneUrl = null;
    amb.indoor = lastRoom && !lastRoom.outdoor && !specific;
    if (bedUrl !== amb.bedUrl) { stopLoop(amb.bed); amb.bed = bedUrl ? startLoop(bedUrl, settings.ambVol) : null; amb.bedUrl = bedUrl; }
    if (toneUrl !== amb.toneUrl) { stopLoop(amb.tone); amb.tone = toneUrl ? startLoop(toneUrl, settings.ambVol * .6) : null; amb.toneUrl = toneUrl; }
    var weatherUrl = lastRoom && ['rain', 'storm'].includes(lastRoom.weather) ? MANIFEST.event['amb.weather.rain'] || null : null;
    if (weatherUrl !== amb.weatherUrl) { stopLoop(amb.weather); amb.weather = weatherUrl ? startLoop(weatherUrl, 0) : null; amb.weatherUrl = weatherUrl; }
    resumeLoop(amb.bed); resumeLoop(amb.tone); resumeLoop(amb.weather);
    if (!bedUrl && !toneUrl && !amb.drone) drone(true);
    else if ((bedUrl || toneUrl) && amb.drone) drone(false);
    applyVolumes();
  }
  function applyVolumes(){ var dk = (radio.el && !radio.el.paused) ? .3 : 1; if (amb.weather) fadeTo(amb.weather, dk * settings.ambVol * (lastRoom && lastRoom.outdoor ? .7 : .2), 250); if (amb.bed) fadeTo(amb.bed, dk * settings.ambVol * (amb.indoor ? (amb.tone ? .3 : .6) : 1), 250); if (amb.tone) fadeTo(amb.tone, dk * settings.ambVol * .6, 250); if (amb.drone) { try { amb.drone.g.gain.value = dk * .02 * settings.ambVol; } catch (e) {} } }
  document.addEventListener('visibilitychange', function(){ if (lastRoom) ambienceFor(lastRoom.roomId, lastRoom.district); });
  function compose(prefix, id){
    if (input.value.trim()) { addLine('Your command box already has a draft. Send or clear it first.', 'system'); input.focus(); return; }
    input.value = prefix; composeHangoutId = id || null; input.focus();
  }
  if (window.ReverieRoom) window.ReverieRoom.init({ send: send, describe: function(text) { addLine(text, 'system'); }, compose: compose });
  if (window.ReverieExplore) window.ReverieExplore.init({ send: send, compose: compose });
  if (window.ReverieGuide) window.ReverieGuide.init({ send: send });
  var unlocked = false;
  function unlock(){ unlocked = true; window.ReverieAudio.unlock(); if (lastRoom) ambienceFor(lastRoom.roomId, lastRoom.district); }
  window.ReverieAudio.onStatus(function(label){ $('soundRetry').hidden = !label; if (label) $('soundRetry').textContent = label; });
  document.addEventListener('pointerdown', unlock); document.addEventListener('keydown', unlock); document.addEventListener('click', unlock);
  $('soundRetry').addEventListener('click', unlock);

  /* ── LOG ─────────────────────────────────────────────────────────────── */
  /* Part 180 — SPEECH DISCIPLINE (her words: "sometimes voiceover interrupts
   * itself"). Four causes were in this file: every line was its own live
   * region addition, so a room description arrived as six announcements
   * that VoiceOver could start and drop; the log trimmed itself WHILE it was
   * being read; a second live region ("Doing: look") raced the first; and a
   * live event from the room could land in the middle of a reply. Now every
   * line written in one tick goes into ONE container and the region gets
   * one addition; trimming happens when the next command starts; the status
   * line is silent; and live events wait for a quiet moment sized to the
   * text just read (about 45 ms a character, never more than nine seconds)
   * before they are read as one addition of their own. */
  var batch = null, batchTimer = null, quietUntil = 0;
  function addLine(text, cls){
    if (!text) return;
    var p = document.createElement('p'); p.className = cls || 'world'; p.textContent = text;
    if (!batch) { batch = document.createElement('div'); batch.className = 'turn'; batchTimer = setTimeout(flushLines, 0); }
    batch.appendChild(p);
  }
  function flushLines(){
    clearTimeout(batchTimer); batchTimer = null;
    if (!batch || !batch.children.length) { batch = null; return; }
    var following = logEl.scrollHeight - logEl.scrollTop - logEl.clientHeight < 50;
    var chars = (batch.textContent || '').length;
    logEl.appendChild(batch); batch = null;
    if (following) logEl.scrollTop = logEl.scrollHeight;
    else $('latestBtn').hidden = false;
    quietUntil = Date.now() + Math.min(9000, 250 + chars * 45);
  }
  function trimLog(){ while (logEl.children.length > 160) logEl.removeChild(logEl.firstChild); }
  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  $('latestBtn').addEventListener('click', function(){ logEl.scrollTop = logEl.scrollHeight; this.hidden = true; logEl.focus(); });
  function syncButtons(box, rows, family, update){
    var existing = new Map();
    Array.from(box.children).forEach(function(b){
      if (b.dataset.family !== family) return;
      /* a button kept only because it had focus goes once focus has moved on */
      if (b.dataset.stale && b !== document.activeElement) { b.remove(); return; }
      existing.set(b.dataset.key, b);
    });
    rows.forEach(function(row, index){
      var key = String(row.key), b = existing.get(key);
      if (!b) { b = document.createElement('button'); b.type = 'button'; b.dataset.family = family; b.dataset.key = key; box.appendChild(b); }
      existing.delete(key); update(b, row);
      if (b.dataset.stale) { delete b.dataset.stale; b.disabled = false; }
    });
    /* Part 180: a focused button is never pulled out from under the reader
     * (a focus jump is an interruption). It stays, disabled and marked gone,
     * until focus leaves it. */
    existing.forEach(function(b){
      if (b === document.activeElement) { b.disabled = true; b.dataset.stale = '1'; b.setAttribute('aria-label', (b.textContent || '') + ', gone now'); }
      else b.remove();
    });
  }

  /* ── RENDER ──────────────────────────────────────────────────────────── */
  var DIRS = { n: 'north', s: 'south', e: 'east', w: 'west', ne: 'northeast', nw: 'northwest', se: 'southeast', sw: 'southwest', u: 'up', d: 'down', 'in': 'in', out: 'out' };
  var WATER_ROOMS = { the_pier: 1, pier_seven: 1, the_breakwater: 1, the_lake_dock: 1, ferry_dock_hook: 1, the_docks: 1, the_ferry_pilings: 1, hook_front_street: 1, sweetwater_park: 1 };
  function renderRoom(room, hud, announce){
    if (window.ReverieGuide) window.ReverieGuide.room(room);
    lastRoom = room;
    if (window.ReverieRoom) window.ReverieRoom.render(room, hud);
    if (window.ReverieExplore) window.ReverieExplore.render(room);
    $('s-name').textContent = room.name || ''; $('s-desc').textContent = room.desc || '';
    var scene = $('scene'); scene.dataset.ward = room.district || 'gate';
    if (hud) { scene.dataset.dark = hud.dark ? '1' : '0'; scene.dataset.wx = room.outdoor ? (hud.weather || 'clear') : 'clear'; $('s-ward').textContent = hud.ward || ''; }
    scene.dataset.water = WATER_ROOMS[room.roomId] || (room.roomId && room.roomId.indexOf('houseboat') >= 0) ? '1' : '0';
    if (announce) {
      addLine(room.name + '. ' + room.desc, 'room');
      var bits = ['Exits: ' + ((room.exitsDetail && room.exitsDetail.length) ? room.exitsDetail.map(function(e){ return e.label + ' to ' + e.to + (e.locked ? ' (locked)' : ''); }).join('; ') : 'none') + '.'];
      if (room.items && room.items.length) bits.push('Here: ' + room.items.join(', ') + '.');
      if (room.people && room.people.length) bits.push('Present: ' + room.people.join('; ') + '.'); else bits.push('Nobody else here.');
      addLine(room.orientation ? room.orientation.slice(1).join(' ') : bits.join(' '), 'world');
    }
    renderPeople(room.peopleDetail || [], room.items || [], room.furniture || []);
    renderExits(room.exitsDetail || []);
    ambienceFor(room.roomId, room.district);
  }
  function renderPeople(people, items, furniture){
    if (lastRoom) { lastRoom.peopleDetail = people; if (window.ReverieExplore) window.ReverieExplore.render(lastRoom); }
    if (window.ReverieRoom) window.ReverieRoom.people(people);
    var box = $('people');
    $('hereTitle').textContent = people.length ? 'Here with you' : 'Nobody else here';
    syncButtons(box, people.map(function(p){ return Object.assign({ key: p.id }, p); }), 'person', function(b, p){
      b.className = 'chip person';
      b.textContent = p.line; b.setAttribute('aria-label', p.line + '. Opens choices.');
      b.onclick = function(){ openMenu(p); };
    });
    syncButtons($('things'), items.concat(furniture).map(function(it){ return { key: it }; }), 'thing', function(b, it){
      b.className = 'chip thing'; b.textContent = it.key; b.setAttribute('aria-label', it.key + '. Look at it.');
      b.onclick = function(){ send('look ' + it.key.replace(/^(a|an|the|some)\\s+/i, '')); };
    });
    if (MENU_FOR && !people.some(function(p){ return p.id === MENU_FOR; })) closeMenu();
  }
  function openMenu(p){
    MENU_FOR = p.id;
    var m = $('personMenu'); m.innerHTML = ''; m.hidden = false; m.setAttribute('aria-label', 'What to do with ' + p.name);
    var h = document.createElement('span'); h.className = 'pill'; h.textContent = p.name + ':'; m.appendChild(h);
    (p.cmds || []).forEach(function(c){
      var b = document.createElement('button'); b.type = 'button'; b.className = 'chip act'; b.textContent = c.label; b.setAttribute('aria-label', c.label + ' ' + p.name);
      b.addEventListener('click', function(){ if (/whisper|teach/.test(c.cmd)) { compose(c.cmd + ' '); } else send(c.cmd); });
      m.appendChild(b);
    });
    var x = document.createElement('button'); x.type = 'button'; x.className = 'chip'; x.textContent = 'Close'; x.addEventListener('click', closeMenu); m.appendChild(x);
    if (m.firstElementChild && m.children[1]) m.children[1].focus();
  }
  function closeMenu(){ var m = $('personMenu'), hadFocus = m.contains(document.activeElement), who = MENU_FOR; MENU_FOR = null; m.hidden = true; m.innerHTML = ''; if (hadFocus) { var b = Array.from($('people').children).find(function(p){ return p.dataset.key === who; }); (b || input).focus(); } }
  function renderExits(exits){
    var by = {}; exits.forEach(function(e){ by[e.dir] = e; });
    Array.prototype.forEach.call(document.querySelectorAll('#compass button[data-dir], #vert button[data-dir]'), function(b){
      var d = b.getAttribute('data-dir'), e = by[d];
      b.disabled = !e;
      var small = b.querySelector('small'); if (small) small.textContent = e ? e.to : '';
      b.setAttribute('aria-label', e ? (DIRS[d] + ', to ' + e.to + (e.locked ? ', locked' : '')) : (DIRS[d] + ', no way'));
    });
    /* odd exits (named doors) get chips */
    var box = $('moveActs'); var odd = exits.filter(function(e){ return !DIRS[e.dir]; });
    syncButtons(box, odd.map(function(e){ return Object.assign({ key: e.dir }, e); }), 'exit', function(b, e){ b.className = 'chip act move'; b.textContent = e.label + ' to ' + e.to + (e.locked ? ' (locked)' : ''); b.onclick = function(){ send('go ' + e.dir); }; });
  }
  function renderActions(actions){
    var groups = { here: $('hereActs'), move: $('moveActs'), self: $('selfActs') };
    Object.keys(groups).forEach(function(g){
      var rows = (actions || []).filter(function(a){ return (groups[a.group] ? a.group : 'here') === g; }).map(function(a){ return Object.assign({ key: a.cmd }, a); });
      syncButtons(groups[g], rows, 'act', function(b, a){
        b.className = 'chip act ' + g; b.textContent = a.label; b.title = a.hint || '';
        b.onclick = function(){ if (a.cmd === 'cab' || a.cmd === 'pawn') { compose(a.cmd + ' '); addLine(a.cmd === 'cab' ? 'Cab to where? Type a place after "cab" and send.' : 'Pawn what? Type the thing after "pawn" and send.', 'system'); } else send(a.cmd); };
      });
    });
    $('actBox').classList.toggle('hidden', !$('hereActs').children.length);
  }
  function renderHud(h){
    if (!h) return;
    $('m-name').textContent = h.name || ''; $('m-ward').textContent = h.ward || ''; $('m-clock').textContent = h.clock || ''; $('m-coin').textContent = (h.coin != null ? '$' + Number(h.coin).toLocaleString() : '');
    if (!h.meters) return;
    $('mood').textContent = 'Mood: ' + (h.mood || '—') + (h.hint ? ' — ' + h.hint : '');
    var m = $('meters'); m.innerHTML = '';
    h.meters.forEach(function(x){
      var row = document.createElement('div'); row.className = 'meter';
      row.innerHTML = '<span>' + esc(x.key.charAt(0).toUpperCase() + x.key.slice(1)) + '</span><div class="bar" aria-hidden="true"><i class="' + (x.value < 20 ? 'bad' : x.value < 40 ? 'low' : '') + '" style="width:' + x.value + '%"></i></div><span class="word">' + esc(x.value) + ' ' + esc(x.word) + '</span>';
      row.setAttribute('aria-label', x.key + ' ' + x.value + ' out of 100, ' + x.word);
      m.appendChild(row);
    });
    var kv = [];
    if (h.skills && h.skills.length) kv.push('<span>Skills: <b>' + esc(h.skills.join(', ')) + '</b></span>');
    if (h.home) kv.push('<span>Home: <b>' + esc(h.home) + '</b></span>');
    if (h.partner) kv.push('<span>Partner: <b>' + esc(h.partner) + '</b></span>');
    if (h.marks && h.marks.length) kv.push('<span>Marks: <b>' + esc(h.marks.join(', ')) + '</b></span>');
    kv.push('<span>' + esc(h.weatherLine || '') + '</span>');
    $('kv').innerHTML = kv.join('');
    renderWants(h);
  }
  /* Part 296 — today's wants and the life goal. Each open want is a button
   * that explains itself and offers to walk you there; done ones stay listed,
   * struck through, until the day turns. */
  function renderWants(h){
    var box = $('wantsBox');
    if (!h || !h.wants) { box.hidden = true; return; }
    box.hidden = false;
    var open = h.wants.filter(function(w){ return !w.done; }).length;
    $('wantsTitle').textContent = open ? 'Today you want (' + (h.satisfaction || 0) + ' satisfaction)' : 'Every want done today (' + (h.satisfaction || 0) + ' satisfaction)';
    syncButtons($('wantsList'), h.wants.map(function(w){ return Object.assign({ key: w.id + (w.done ? ':done' : '') }, w); }), 'want', function(b, w){
      b.className = 'chip want' + (w.done ? ' done' : '');
      b.textContent = (w.done ? 'Done: ' : '') + w.text + ' · ' + w.pts;
      b.setAttribute('aria-label', (w.done ? 'Done. ' : 'Want: ') + w.text + ', ' + w.pts + ' satisfaction.' + (w.done ? '' : ' Tap to hear how.'));
      b.disabled = !!w.done;
      b.onclick = function(){ if (!w.done) send('want ' + w.id); };
    });
    var g = h.goal;
    $('goalLine').textContent = g ? (g.done ? 'Life goal, ' + g.aspiration + ': every step done. Say "aspiration" to pick a new one.' : 'Life goal, ' + g.aspiration + ', step ' + g.step + ' of ' + g.of + ': ' + g.next + '.') : 'No life goal chosen yet. Say "aspiration" to pick one.';
  }
  function renderChoices(choices, freeText, step, title){
    $('choicesTitle').textContent = title || 'Choose';
    var box = $('choicesBox'), list = $('choices'), hadFocus = list.contains(document.activeElement), changed = list.dataset.menu !== JSON.stringify(choices || []);
    list.dataset.step = step || '';
    list.dataset.menu = JSON.stringify(choices || []);
    box.classList.toggle('hidden', !choices || !choices.length);
    syncButtons(list, (choices || []).map(function(c){ return Object.assign({ key: c.cmd }, c); }), 'choice', function(b, c){ b.className = 'choice'; b.textContent = c.label; b.onclick = function(){ if (c.compose) { if (!input.value.trim()) input.value = c.cmd; input.focus(); } else send(c.cmd); }; });
    if (sending && changed && (hadFocus || document.activeElement === commandFocus)) {
      var next = choices && choices.length ? list.querySelector('button:not([data-stale])') : $('explorationTitle');
      if (next) next.focus();
    }
    else if (freeText && (!choices || !choices.length)) input.focus();
  }
  function setMode(mode){
    var creating = mode === 'create';
    $('explorationPanel').hidden = creating || !lastRoom;
    ['moveBox', 'actBox', 'hudBox', 'hereBox', 'pocketBox'].forEach(function(id){ var el = $(id); if (el) el.classList.toggle('hidden', creating); });
    if (creating) { $('s-name').textContent = 'Becoming somebody'; $('s-desc').textContent = 'Answer the questions — tap, type, or say them. "back" goes back, "help" explains.'; $('s-ward').textContent = 'Reverie'; }
  }

  function render(d){
    var mode = d.mode || 'play';
    setMode(mode);
    var lines = d.lines || [];
    /* the MEANWHILE recap comes structured too; read the pieces, not the pipe-joined line */
    if (d.meanwhile && d.meanwhile.length) {
      lines = lines.filter(function(l){ return !/^MEANWHILE/.test(l); });
      d.meanwhile.forEach(function(m){ addLine(m.text, 'live'); });
    }
    lines.forEach(function(l){ addLine(l, /flickered|does not know|lost track/.test(l) && !d.ok ? 'err' : (mode === 'create' && l === lines[lines.length - 1] && d.choices ? 'prompt' : 'world')); });
    if (mode === 'play' && window.ReverieRoom && window.ReverieRoom.speech) lines.forEach(function(l){
      var mine = /^You (say|ask|exclaim|speak)[^:"“]*:\\s*["“](.+)["”]\\s*$/.exec(l);
      if (mine && d.hud) { window.ReverieRoom.speech({ actor: d.hud.name, text: '"' + mine[2] + '"', kind: 'say' }); return; }
      var theirs = /^([A-Z][\\w’'.-]*(?: [A-Z][\\w’'.-]*){0,3}): ["“](.+)["”]\\s*$/.exec(l);
      if (theirs) window.ReverieRoom.speech({ actor: theirs[1], text: '"' + theirs[2] + '"', kind: 'say' });
    });
    if (d.room) renderRoom(d.room, d.hud, !d.orientationRead && (settings.verbose || d.born || !lastRoom || d.room.roomId !== lastRoom.roomId));
    else if (d.here && lastRoom && d.here.roomId !== lastRoom.roomId) refreshHere(false);
    if (d.hud) renderHud(d.hud);
    if (d.people && !d.room) renderPeople(d.people, (lastRoom && lastRoom.items) || [], (lastRoom && lastRoom.furniture) || []);
    if (d.exits && !d.room) renderExits(d.exits);
    if (d.actions) renderActions(d.actions);
    renderChoices(d.choices, d.freeText, d.step, d.menuTitle);
    var kinds = Array.from(new Set((d.kinds || []).concat(d.sounds || [])));
    if (!d.ok && !kinds.length) kinds = ['err'];
    playKinds(kinds);
    if (d.radio) playRadio(d.radio);
    if (d.radioStop) stopRadio();
    if (window.ReverieRoom) window.ReverieRoom.result(d);
    if (window.ReverieGuide) window.ReverieGuide.result(d);
    if (mode === 'play' && d.born) { $('m-live').textContent = live ? 'live' : 'quiet'; }
  }

  /* ── NETWORK ─────────────────────────────────────────────────────────── */
  async function getToken(){ try { var r = await fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }); if (!r.ok) return null; var j = await r.json(); return j && j.token || null; } catch (e) { return null; } }
  async function post(cmd, expectedRoomId, expectedExit){
    if (composeHangoutId && /^hangout add /i.test(cmd)) cmd += ' @' + composeHangoutId;
    var body = JSON.stringify({ command: cmd, live: live, radioAudio: true, expectedRoomId: expectedRoomId, expectedExit: expectedExit });
    var r = await fetch('/api/world/command', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: body });
    if (r.status === 401) { TOKEN = await getToken(); if (TOKEN) r = await fetch('/api/world/command', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' }, body: body }); }
    return r;
  }
  var stateEpoch = 0, hereSerial = 0;
  var sending = false, pendingLive = [], seenSeqs = new Set(), streamCursor = null, streamRetry = null;
  var commandFocus = null;
  async function send(cmd, expectedRoomId, expectedExit){
    cmd = (cmd || '').trim(); if (!cmd || sending) return;
    expectedRoomId = expectedRoomId || (lastRoom && lastRoom.roomId) || undefined;
    stateEpoch++;
    commandFocus = document.activeElement;
    sending = true;
    if (window.ReverieExplore) window.ReverieExplore.busy(true);
    $('cmdForm').setAttribute('aria-busy', 'true');
    $('cmdForm').querySelector('[type="submit"]').disabled = true;
    trimLog();
    addLine(cmd, 'you');
    hist.push(cmd); if (hist.length > 60) hist.shift(); histIx = hist.length;
    closeMenu();
    try {
      var r = await post(cmd, expectedRoomId, expectedExit);
      if (r.status === 401) { addLine('The gate lost track of you — sign in on the main site, then come back.', 'err'); playKind('err'); return; }
      if (!r.ok) { if (!input.value) input.value = cmd; addLine('The world could not confirm that action (' + r.status + '). Check look or status before repeating an action that spends money.', 'err'); playKind('err'); return; }
      var d = await r.json();
      (d.seenSeqs || []).forEach(function(seq){ seenSeqs.add(seq); });
      while (seenSeqs.size > 200) seenSeqs.delete(seenSeqs.values().next().value);
      if (d.ok && /^hangout add /i.test(cmd)) composeHangoutId = null;
      render(d);
    } catch (e) { if (!input.value) input.value = cmd; addLine('The connection was interrupted. Your command is in the box. Check look or status before repeating an action that spends money.', 'err'); playKind('err'); }
    finally { stateEpoch++; sending = false; if (window.ReverieExplore) window.ReverieExplore.busy(false); $('cmdForm').setAttribute('aria-busy', 'false'); $('cmdForm').querySelector('[type="submit"]').disabled = false; scheduleLiveFlush(); }
  }
  document.querySelectorAll('[data-quick]').forEach(function(button){ button.addEventListener('click', function(){ send(button.dataset.quick); }); });
  document.addEventListener('reverie-scene-action', function(event){
    var action = event.detail;
    if (sending || !lastRoom || !action || action.roomId !== lastRoom.roomId) return;
    if (action.personId) {
      var person = (lastRoom.peopleDetail || []).find(function(p){ return p.id === action.personId; });
      if (person) openMenu(person);
    } else if (action.direction) {
      var exit = (lastRoom.exitsDetail || []).find(function(e){ return e.dir === action.direction && !e.missing; });
      if (exit) send('go ' + exit.dir, lastRoom.roomId, { dir: exit.dir, toId: exit.toId });
    } else if (action.command === 'wardrobe' || Array.from($('hereActs').children).some(function(b){ return b.dataset.key === action.command; })) send(action.command, lastRoom.roomId);
  });
  var hereTimer = null;
  function refreshHere(announcePeople){
    clearTimeout(hereTimer);
    var serial = ++hereSerial;
    hereTimer = setTimeout(async function(){
      if (sending || document.hidden) return;
      var epoch = stateEpoch;
      try {
        var r = await fetch('/api/world/here', { headers: { Authorization: 'Bearer ' + TOKEN } });
        if (!r.ok) return; var d = await r.json(); if (!d.ok || sending || epoch !== stateEpoch || serial !== hereSerial) return;
        var moved = !lastRoom || d.room.roomId !== lastRoom.roomId;
        renderRoom(d.room, d.hud, moved);
        renderHud(d.hud); renderActions(d.actions);
      } catch (e) {}
    }, 350);
  }

  /* ── LIVE STREAM ─────────────────────────────────────────────────────── */
  async function startStream(){
    if (!settings.live || streamAbort || !TOKEN || document.hidden) return;
    clearTimeout(streamRetry);
    var ctrl = new AbortController(); streamAbort = ctrl;
    var retry = true;
    try {
      var r = await fetch('/api/world/stream' + (streamCursor === null ? '' : '?after=' + streamCursor), { headers: { Authorization: 'Bearer ' + TOKEN }, signal: ctrl.signal });
      if (r.status === 401) { TOKEN = await getToken(); retry = !!TOKEN; }
      if (r.status === 403) retry = false;
      if (!r.ok || !r.body) return;
      refreshHere(false);
      live = true; $('m-live').textContent = 'live'; $('m-live').setAttribute('aria-label', 'Hearing the room live');
      var reader = r.body.getReader(), dec = new TextDecoder(), buf = '';
      while (true) {
        var chunk = await reader.read(); if (chunk.done) break;
        buf += dec.decode(chunk.value, { stream: true });
        var parts = buf.split('\\n\\n'); buf = parts.pop();
        parts.forEach(function(block){
          block.split('\\n').forEach(function(line){
            if (line.indexOf('data:') !== 0) return;
            try { var d = JSON.parse(line.slice(5).trim()); onLive(d); } catch (e) {}
          });
        });
      }
    } catch (e) { /* aborted or dropped */ }
    finally {
      if (streamAbort === ctrl) {
        streamAbort = null; live = false; $('m-live').textContent = settings.live ? 'reconnecting' : 'quiet'; $('m-live').setAttribute('aria-label', settings.live ? 'Live connection paused; commands still work' : 'Live room listening off');
        if (retry && settings.live && !document.hidden && !ctrl.signal.aborted) streamRetry = setTimeout(startStream, 4000);
      }
    }
  }
  function stopStream(){ clearTimeout(streamRetry); if (streamAbort) { streamAbort.abort(); streamAbort = null; } live = false; $('m-live').textContent = 'quiet'; $('m-live').setAttribute('aria-label', 'Live room listening paused'); }
  var liveFlushTimer = null;
  function scheduleLiveFlush(){ if (liveFlushTimer) return; liveFlushTimer = setTimeout(flushLive, Math.max(120, quietUntil - Date.now() + 60)); }
  function flushLive(){
    liveFlushTimer = null;
    if (!pendingLive.length) return;
    if (sending || Date.now() < quietUntil) { scheduleLiveFlush(); return; }
    var q = pendingLive; pendingLive = []; q.forEach(onLiveNow);
  }
  function onLive(d){
    if (d.end) return;
    if (sending || Date.now() < quietUntil) { pendingLive.push(d); scheduleLiveFlush(); return; }
    onLiveNow(d);
  }
  function onLiveNow(d){
    if (Number.isSafeInteger(d.cursor)) streamCursor = d.cursor;
    var moved = false;
    (d.events || []).forEach(function(e){
      if (e.seq && seenSeqs.has(e.seq)) return;
      if (e.seq) seenSeqs.add(e.seq);
      if (lastRoom && e.roomId && e.roomId !== lastRoom.roomId && e.roomId.indexOf('whisper:') !== 0) return;
      addLine(e.text, e.kind === 'system' ? 'system live' : 'live');
      playKind(e.sound || e.kind);
      if (window.ReverieRoom && window.ReverieRoom.speech && e.roomId && e.roomId.indexOf('whisper:') !== 0) window.ReverieRoom.speech({ actor: e.actor, text: e.text, kind: e.kind });
      if (e.kind === 'pose' || e.kind === 'emote' || e.kind === 'enter' || e.kind === 'leave' || e.kind === 'hangout' || /moves off|comes through|heads out|arrives|comes in|let in/.test(e.text)) moved = true;
    });
    while (seenSeqs.size > 200) seenSeqs.delete(seenSeqs.values().next().value);
    if (moved) refreshHere(false);
  }

  /* ── DICTATION (Deepgram, the same lane as voice notes) ──────────────── */
  var rec = null, recChunks = [];
  async function toggleMic(){
    var btn = $('micBtn');
    if (rec && rec.state === 'recording') { rec.stop(); return; }
    if (!navigator.mediaDevices || !window.MediaRecorder) { addLine('This browser cannot record. Type instead.', 'err'); return; }
    try {
      var stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      var mime = MediaRecorder.isTypeSupported('audio/webm;codecs=opus') ? 'audio/webm;codecs=opus' : (MediaRecorder.isTypeSupported('audio/mp4') ? 'audio/mp4' : '');
      rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined); recChunks = [];
      rec.ondataavailable = function(ev){ if (ev.data && ev.data.size) recChunks.push(ev.data); };
      rec.onstop = async function(){
        btn.setAttribute('aria-pressed', 'false'); btn.textContent = '🎤 Talk'; playKind('mic_off');
        stream.getTracks().forEach(function(t){ t.stop(); });
        var blob = new Blob(recChunks, { type: rec.mimeType || 'audio/webm' });
        if (blob.size < 800) { addLine('Heard nothing. Try again, a little longer.', 'system'); return; }
        addLine('Listening back…', 'system');
        try {
          var r = await fetch('/api/kade/transcribe', { method: 'POST', headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': blob.type }, body: blob });
          var j = await r.json();
          if (!r.ok || !j.transcript) { addLine('Could not make that out. Try again.', 'err'); return; }
          var t = String(j.transcript).trim().replace(/[.!?]+$/, '').toLowerCase();
          send(t);
        } catch (e) { addLine('The ears are offline. Type it instead.', 'err'); }
      };
      rec.start(); btn.setAttribute('aria-pressed', 'true'); btn.textContent = '■ Stop'; playKind('mic_on');
      addLine('Listening — say a command, then tap the microphone again.', 'system');
      setTimeout(function(){ if (rec && rec.state === 'recording') rec.stop(); }, 12000);
    } catch (e) { addLine('No microphone permission. Type instead.', 'err'); }
  }

  /* ── WIRING ──────────────────────────────────────────────────────────── */
  $('cmdForm').addEventListener('submit', function(ev){ ev.preventDefault(); if (sending) return; var c = input.value; input.value = ''; send(c); input.focus(); });
  input.addEventListener('keydown', function(ev){
    if (ev.key === 'ArrowUp') { if (histIx > 0) { ev.preventDefault(); histIx--; input.value = hist[histIx] || ''; } }
    else if (ev.key === 'ArrowDown') { if (histIx < hist.length) { ev.preventDefault(); histIx++; input.value = hist[histIx] || ''; } }
    else if (ev.key === 'Escape') { input.value = ''; closeMenu(); }
  });
  Array.prototype.forEach.call(document.querySelectorAll('#compass button[data-dir], #vert button[data-dir]'), function(b){ b.addEventListener('click', function(){ send(b.getAttribute('data-dir')); }); });
  $('lookBtn').addEventListener('click', function(){ send('look'); });
  $('micBtn').addEventListener('click', toggleMic);

  function renderToggles(){
    $('sfxToggle').textContent = 'Sounds: ' + (settings.sfx ? 'on' : 'off'); $('sfxToggle').setAttribute('aria-pressed', String(settings.sfx));
    $('ambToggle').textContent = 'Ambience: ' + (settings.amb ? 'on' : 'off'); $('ambToggle').setAttribute('aria-pressed', String(settings.amb));
    $('verboseToggle').textContent = 'Read the room on every move: ' + (settings.verbose ? 'on' : 'off'); $('verboseToggle').setAttribute('aria-pressed', String(settings.verbose));
    $('liveToggle').textContent = 'Hear the room live: ' + (settings.live ? 'on' : 'off'); $('liveToggle').setAttribute('aria-pressed', String(settings.live));
    $('sfxVol').value = Math.round(settings.sfxVol * 100); $('ambVol').value = Math.round(settings.ambVol * 100);
  }
  $('sfxToggle').addEventListener('click', function(){ settings.sfx = !settings.sfx; saveSettings(); renderToggles(); if (settings.sfx) playKind('say'); });
  $('ambToggle').addEventListener('click', function(){ settings.amb = !settings.amb; saveSettings(); renderToggles(); if (lastRoom) ambienceFor(lastRoom.roomId, lastRoom.district); });
  $('verboseToggle').addEventListener('click', function(){ settings.verbose = !settings.verbose; saveSettings(); renderToggles(); });
  $('liveToggle').addEventListener('click', function(){ settings.live = !settings.live; saveSettings(); renderToggles(); if (settings.live) startStream(); else stopStream(); });
  $('sfxVol').addEventListener('input', function(){ settings.sfxVol = this.value / 100; saveSettings(); });
  $('sfxVol').addEventListener('change', function(){ playKind('coin'); });
  $('ambVol').addEventListener('input', function(){ settings.ambVol = this.value / 100; saveSettings(); applyVolumes(); });
  $('testSound').addEventListener('click', function(){ unlock(); playKinds(['enter', 'coin', 'say']); addLine('That was: a door, a coin, a voice.', 'system'); });
  renderToggles();

  document.addEventListener('visibilitychange', function(){ if (document.hidden) stopStream(); else if (settings.live) startStream(); });
  window.addEventListener('pagehide', function(){ stopRadio(true); });
  var presenceTimer = null;
  function watchPresence(){
    clearInterval(presenceTimer);
    if (document.hidden) return;
    refreshHere(false);
    presenceTimer = setInterval(function(){ if (TOKEN && lastRoom) refreshHere(false); }, 20000);
  }
  document.addEventListener('visibilitychange', watchPresence);
  window.addEventListener('pageshow', watchPresence);
  window.addEventListener('pagehide', function(){ stopStream(); clearInterval(presenceTimer); clearTimeout(hereTimer); hereSerial++; });

  (async function init(){
    input.disabled = true; input.placeholder = 'signing you in…';
    TOKEN = await getToken();
    if (!TOKEN) { addLine('Sign in on the main site first, then come back to the gate.', 'err'); $('s-desc').textContent = 'Sign in first.'; return; }
    try { var m = await (await fetch('/api/world/sounds', { headers: { Authorization: 'Bearer ' + TOKEN } })).json(); if (m) { MANIFEST.event = m.event || {}; MANIFEST.room = m.room || {}; MANIFEST.district = m.district || {}; } } catch (e) {}
    addLine('Reverie. Tap, type, or talk — all three work. "help" explains, "what" says what you can do right where you are.', 'system');
    await send('look');
    input.disabled = false; input.placeholder = 'type, or tap a button';
    startStream();
    watchPresence();
  })();
})();
</script>
</body></html>
`;

/* Dec 5 2026 (Kade: "can we make a form so they can do it themselves?"). After the break-in every
 * family password was reset to a temporary one, and the website had no way to change it: only the
 * iPhone app had a Change password screen. This page is that screen for the website. It signs in the
 * same way as every page here (a token from /api/auth/refresh, the httpOnly cookie the SPA uses) and
 * calls the existing POST /api/auth/changePassword, which proves the current password, keeps this
 * sign-in (the cookie goes along) and ends every other one. Nothing new on the server side.
 * The script below uses no dollar-brace placeholders: the page is a template literal, so one would be
 * filled in here on the server instead of running in the browser. */
const changePasswordHtml = `<!doctype html><html lang="en"><head><title>Change your password — Kade-AI</title>${SHARED_HEAD}
<style>
  form label { display:block; font-weight:600; margin:.9rem 0 .3rem; }
  form input[type=password], form input[type=text] { width:100%; font-size:1.1rem; padding:.6rem .7rem; border-radius:10px; border:1px solid #b9bfc9; background:#fff; color:#16181d; }
  @media (prefers-color-scheme: dark){ form input[type=password], form input[type=text]{ background:#242830; color:#e7e9ee; border-color:#3a3f49; } }
  form input[aria-invalid=true] { border:2px solid #8a1f1f; }
  .showpw { display:flex; align-items:center; gap:.5rem; font-weight:400; margin-top:.4rem; }
  .showpw input { width:1.3rem; height:1.3rem; }
  .pickbtn { display:inline-block; font-size:1.1rem; font-weight:700; padding:.9rem 1.6rem; border-radius:12px; border:0; background:#1f7a49; color:#fff; cursor:pointer; margin-top:1rem; text-decoration:none; }
  .pickbtn:focus-visible, form input:focus-visible { outline:4px solid #ffbf47; outline-offset:3px; }
  .status { margin:1rem 0; font-weight:600; }
  #err { padding:.7rem .9rem; border-radius:10px; font-weight:600; }
  #err:focus { outline:3px solid #ffbf47; outline-offset:2px; }
  h2:focus { outline:none; }
</style>
</head><body>
<main>
<a class="back" href="/you">&larr; Back to You</a>
<h1>Change your password</h1>
<div id="status" class="status" role="status" aria-live="polite"></div>
<p id="err" class="err" tabindex="-1" hidden></p>
<section id="signin" hidden>
  <h2 id="hSignin" tabindex="-1">Sign in first</h2>
  <p>To change your password, sign in on this website. After you sign in, this page opens again.</p>
  <p>If you have not changed your password since November 27, sign in with the password in the email called Your new password for kademurdock.com.</p>
  <p><a class="pickbtn" href="/login?redirect_to=%2Fchange-password">Go to sign in</a></p>
  <p>If the chat opens instead, come back to this page: open this same link again, or go to You, then Change Your Password.</p>
  <p>Can't sign in, or the emailed password is not working? <a href="/forgot-password">Get a link by email to pick a new password</a>. You do not need your old password for that.</p>
  <p>Do you sign in with a phone number instead of an email address? <a href="/reset-by-phone">Reset your password by phone</a>.</p>
</section>
<section id="formSection" hidden>
  <h2 id="hForm" tabindex="-1">Pick a new password</h2>
  <p id="who-line" class="muted" hidden></p>
  <p class="muted">Type the password you use now, then your new one twice. The new one needs 8 characters or more.</p>
  <form id="pwForm" novalidate>
    <input type="text" id="who" name="username" autocomplete="username" hidden>
    <label class="showpw" for="show"><input type="checkbox" id="show"> Show the passwords as I type</label>
    <label for="cur">Your password now</label>
    <p id="curHint" class="muted">If you have not changed it since November 27, this is the password in the email called Your new password for kademurdock.com.</p>
    <input type="password" id="cur" required maxlength="128" autocomplete="current-password" autocapitalize="none" autocorrect="off" spellcheck="false" aria-describedby="curHint">
    <label for="pw1">New password (8 characters or more)</label>
    <input type="password" id="pw1" required minlength="8" maxlength="128" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false">
    <label for="pw2">Type the new password again</label>
    <input type="password" id="pw2" required minlength="8" maxlength="128" autocomplete="new-password" autocapitalize="none" autocorrect="off" spellcheck="false">
    <button class="pickbtn" type="submit" id="saveBtn">Change my password</button>
  </form>
</section>
<section id="done" hidden>
  <h2 id="hDone" tabindex="-1">Your password is changed</h2>
  <p>Use your new password the next time you sign in, on the website and in the app. Write it down somewhere safe, or let your phone save it.</p>
  <p>If you also talk to Kade-AI on the phone, tell Kade you changed it, so your calls keep working.</p>
  <p><a class="pickbtn" href="/c/new">Back to chat</a></p>
</section>
<p class="muted">Stuck, or think someone else is in your account? Call or text Kade. Kade will never ask you for your password.</p>
</main>
<script>
(function(){
  var TOKEN=null;
  var FIELDS=['cur','pw1','pw2'];
  var statusEl=document.getElementById('status'), errEl=document.getElementById('err');
  function el(id){ return document.getElementById(id); }
  function setStatus(t){ statusEl.textContent=t; }
  function clearErr(){
    errEl.hidden=true; errEl.textContent='';
    FIELDS.forEach(function(id){ var f=el(id); f.removeAttribute('aria-invalid'); f.setAttribute('aria-describedby', id==='cur'?'curHint':''); if(id!=='cur') f.removeAttribute('aria-describedby'); });
  }
  /* Errors take focus so a screen reader reads the reason first; the field to fix is marked and named by the error. */
  function fail(t, fieldId, clearIds){
    setStatus('');
    (clearIds||[]).forEach(function(id){ el(id).value=''; });
    errEl.textContent=t; errEl.hidden=false;
    if(fieldId){ var f=el(fieldId); f.setAttribute('aria-invalid','true'); f.setAttribute('aria-describedby', fieldId==='cur'?'err curHint':'err'); }
    errEl.focus();
  }
  function show(id, heading){ ['signin','formSection','done'].forEach(function(s){ el(s).hidden=(s!==id); }); var h=el(heading); if(h) h.focus(); }
  async function getToken(){
    try{
      var r=await fetch('/api/auth/refresh',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:'{}'});
      if(!r.ok) return null;
      var j=await r.json();
      var u=(j&&j.user)||{};
      if(typeof u.email==='string'){ el('who').value=u.email; }
      if(typeof u.email==='string'||typeof u.name==='string'){
        var line=el('who-line');
        line.textContent='Signed in as '+(u.name||'')+(u.email?(u.name?' ('+u.email+')':u.email):'')+'.';
        line.hidden=false;
      }
      return (j&&j.token)||null;
    }catch(e){ return null; }
  }
  async function send(cur, next){
    return fetch('/api/auth/changePassword',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json','Authorization':'Bearer '+TOKEN},body:JSON.stringify({currentPassword:cur,newPassword:next})});
  }
  function hidePasswords(){ el('show').checked=false; FIELDS.forEach(function(id){ el(id).type='password'; }); }
  el('show').addEventListener('change', function(ev){
    var t=ev.target.checked?'text':'password';
    FIELDS.forEach(function(id){ el(id).type=t; });
  });
  FIELDS.forEach(function(id){ el(id).addEventListener('input', function(){ if(!errEl.hidden) clearErr(); }); });
  var UNKNOWN='We could not tell if your password changed. Try signing in with your new password. If that does not work, use the one you had before.';
  el('pwForm').addEventListener('submit', async function(ev){
    ev.preventDefault();
    clearErr();
    var cur=el('cur').value, a=el('pw1').value, b=el('pw2').value;
    if(!cur){ fail('Type the password you use now.', 'cur'); return; }
    if(a.length<8){ fail('The new password needs 8 characters or more. Type it again.', 'pw1', ['pw1','pw2']); return; }
    if(a!==b){ fail('The two new passwords were different. Type the new password in both boxes again.', 'pw1', ['pw1','pw2']); return; }
    if(a===cur){ fail('The new password is the same as the one you use now. Type a different new password in both boxes.', 'pw1', ['pw1','pw2']); return; }
    var btn=el('saveBtn'); btn.disabled=true;
    var holdButton=false;
    hidePasswords();
    setStatus('Changing your password…');
    try{
      var r=await send(cur, a);
      if(r.status===401){
        TOKEN=await getToken();
        if(TOKEN) r=await send(cur, a);
        if(!TOKEN||r.status===401){ btn.disabled=false; setStatus(''); show('signin','hSignin'); return; }
      }
      var d=null; try{ d=await r.json(); }catch(e){ d=null; }
      if(r.ok){
        FIELDS.forEach(function(id){ el(id).value=''; });
        setStatus('');
        show('done','hDone');
      } else if(r.status===429){
        holdButton=true;
        fail('Too many tries. Wait a few minutes, then try again. Nothing changed.');
        setTimeout(function(){ btn.disabled=false; }, 120000);
      } else if(!d||r.status>=502){
        fail(UNKNOWN);
      } else {
        var msg=(d&&d.message)||'That did not work. Nothing changed. Try again.';
        if(r.status===403&&/^That is not your current password/.test(msg)) fail(msg, 'cur', ['cur']);
        else fail(msg);
      }
    }catch(e){ fail(UNKNOWN); }
    if(!holdButton) btn.disabled=false;
  });
  (async function(){
    setStatus('Checking that you are signed in…');
    TOKEN=await getToken();
    setStatus('');
    if(TOKEN) show('formSection','hForm'); else show('signin','hSignin');
  })();
})();
</script>
</body></html>`;

module.exports = {
  changePasswordHtml,
  feedHtml,
  dashboardHtml,
  creationsHtml,
  wallHtml,
  feedbackHtml,
  notificationsHtml,
  describeHtml,
  toolsHtml,
  youHtml,
  pronunciationDictionaryHtml,
  diaryHtml,
  briefHtml,
  requestAccessHtml,
  phoneResetHtml,
  feedbackFormHtml,
  accessRequestsHtml,
  worldHtml,
  tabBarAsset,
  logsHtml,
  parlorHtml,
  SHARED_HEAD,
};
