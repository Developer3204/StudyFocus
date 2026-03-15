// popup.js — FocusLens v2

const WEBSITE_URL = 'https://jyb9s8vft8aqdzwusi14q.superdev.run';

// ─── DOM refs ─────────────────────────────────────────────────────────────────
const idleScreen     = document.getElementById('idleScreen');
const activeScreen   = document.getElementById('activeScreen');
const sessionBadge   = document.getElementById('sessionBadge');
const badgeLabel     = document.getElementById('badgeLabel');
const yellBanner     = document.getElementById('yellBanner');
const yellSub        = document.getElementById('yellSub');
const yellReturnUrl  = document.getElementById('yellReturnUrl');
const btnSnapBack    = document.getElementById('btnSnapBack');
const focusTabTitle  = document.getElementById('focusTabTitle');
const focusTabUrl    = document.getElementById('focusTabUrl');
const focusTabBadge  = document.getElementById('focusTabBadge');
const btnStart       = document.getElementById('btnStart');
const btnOpen        = document.getElementById('btnOpen');
const btnEnd         = document.getElementById('btnEnd');
const toast          = document.getElementById('toast');
const statActive     = document.getElementById('statActive');
const statSwitches   = document.getElementById('statSwitches');
const statIdle       = document.getElementById('statIdle');
const statBlurs      = document.getElementById('statBlurs');
const domainList     = document.getElementById('domainList');
const domainCount    = document.getElementById('domainCount');
const eventList      = document.getElementById('eventList');
const switchCount    = document.getElementById('switchCount');

// ─── State ────────────────────────────────────────────────────────────────────
let currentOriginTabId = null;
let bannerIsShowing    = false; // single source of truth for banner visibility

// ─── Helpers ──────────────────────────────────────────────────────────────────
function fmtTime(s) {
  const m   = Math.floor(s / 60).toString().padStart(2, '0');
  const sec = (s % 60).toString().padStart(2, '0');
  return `${m}:${sec}`;
}

function safeHostname(url) {
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return url || '—'; }
}

function showToast(msg) {
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2500);
}

function sendMsg(msg, cb) {
  try {
    chrome.runtime.sendMessage(msg, (res) => {
      if (chrome.runtime.lastError) {
        setTimeout(() => { try { chrome.runtime.sendMessage(msg, cb); } catch {} }, 600);
        return;
      }
      if (cb) cb(res);
    });
  } catch {}
}

// ─── Banner: only these two functions touch the banner ────────────────────────

function showBanner(originUrl) {
  const host = safeHostname(originUrl);
  yellSub.textContent       = `You should be on ${host}`;
  yellReturnUrl.textContent = host;
  yellBanner.classList.add('visible');
  sessionBadge.classList.remove('active');
  sessionBadge.classList.add('yelling');
  badgeLabel.textContent    = 'DISTRACTED';
  focusTabBadge.textContent = 'AWAY';
  focusTabBadge.classList.add('away');
  bannerIsShowing = true;
}

function hideBanner() {
  yellBanner.classList.remove('visible');
  sessionBadge.classList.remove('yelling');
  sessionBadge.classList.add('active');
  badgeLabel.textContent    = 'LIVE';
  focusTabBadge.textContent = 'HERE';
  focusTabBadge.classList.remove('away');
  bannerIsShowing = false;
}

// ─── Stats-only update (called by SESSION_TICK — never touches banner) ────────
function updateStats(session) {
  if (!session) return;
  statActive.textContent   = fmtTime(session.activeSeconds || 0);
  statIdle.textContent     = fmtTime(session.idleSeconds   || 0);
  statSwitches.textContent = session.tabSwitchCount        || 0;
  statBlurs.textContent    = session.windowBlurCount       || 0;
}

// ─── Full render (called by SESSION_UPDATE and GET_STATUS — owns banner) ──────
function renderFull(payload) {
  const { session, originTabUrl, originTabTitle: originTitle, isDistracted, originTabId } = payload || {};

  if (originTabId) currentOriginTabId = originTabId;

  if (!session) {
    idleScreen.style.display   = 'flex';
    activeScreen.style.display = 'none';
    sessionBadge.classList.remove('active', 'yelling');
    badgeLabel.textContent = 'IDLE';
    hideBanner();
    return;
  }

  idleScreen.style.display   = 'none';
  activeScreen.style.display = 'block';
  if (!bannerIsShowing) {
    sessionBadge.classList.add('active');
  }

  // Focus tab card
  if (originTabUrl) {
    focusTabTitle.textContent = originTitle || safeHostname(originTabUrl);
    focusTabUrl.textContent   = safeHostname(originTabUrl);
  }

  // Banner: only change state when isDistracted is explicitly a boolean
  // (not undefined/null which means the field wasn't sent)
  if (isDistracted === true) {
    showBanner(originTabUrl || '');
  } else if (isDistracted === false) {
    hideBanner();
  }
  // if isDistracted is undefined → do nothing, leave banner as-is

  updateStats(session);

  // Domain breakdown
  const domains = Object.entries(session.domainTime || {})
    .filter(([, v]) => v.seconds > 0)
    .sort((a, b) => b[1].seconds - a[1].seconds)
    .slice(0, 5);

  domainCount.textContent = Object.keys(session.domainTime || {}).length;
  domainList.innerHTML = domains.length === 0
    ? '<div style="font-size:11px;color:var(--muted);padding:0 0 4px">No data yet</div>'
    : domains.map(([domain, data]) => {
        const pct = Math.round((data.seconds / (domains[0][1].seconds || 1)) * 100);
        return `
          <div class="domain-row">
            <div class="domain-name">${domain}</div>
            <div class="domain-bar-track">
              <div class="domain-bar-fill" style="width:${pct}%"></div>
            </div>
            <div class="domain-time">${fmtTime(data.seconds)}</div>
          </div>`;
      }).join('');

  // Tab switch log
  const switches = [...(session.tabSwitchEvents || [])].reverse().slice(0, 15);
  switchCount.textContent = session.tabSwitchCount || 0;
  eventList.innerHTML = switches.length === 0
    ? `<div class="event-item" style="opacity:0.3">
         <span class="event-time">—</span>
         <span class="event-label">No switches yet</span>
       </div>`
    : switches.map(e => `
        <div class="event-item">
          <span class="event-time">${e.timestamp}</span>
          <span class="event-label">→ ${e.toUrl ? safeHostname(e.toUrl) : '?'}</span>
        </div>`).join('');
}

// ─── Message router — SESSION_TICK only updates stats, never banner ───────────
chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === 'SESSION_TICK') {
    // Ticks fire every second — only refresh numbers, NEVER touch the banner
    updateStats(msg.session);
  } else if (msg.type === 'SESSION_UPDATE') {
    // Full update from a real event (tab switch, idle, blur) — owns the banner
    renderFull(msg);
  } else if (msg.type === 'SESSION_ENDED') {
    renderFull(null);
  }
});

// ─── Snap back ────────────────────────────────────────────────────────────────
btnSnapBack.addEventListener('click', () => {
  if (currentOriginTabId) {
    chrome.tabs.update(currentOriginTabId, { active: true });
  }
});

// ─── Controls ─────────────────────────────────────────────────────────────────
btnStart.addEventListener('click', () => {
  sendMsg({ type: 'START_SESSION' }, (res) => {
    if (res?.ok) showToast('Session started ✓');
  });
});

btnOpen.addEventListener('click', () => {
  chrome.tabs.create({ url: WEBSITE_URL });
});

btnEnd.addEventListener('click', () => {
  sendMsg({ type: 'END_SESSION' }, (res) => {
    if (res?.ok) {
      showToast('Session saved ✓');
      renderFull(null);
    }
  });
});

// ─── Init ─────────────────────────────────────────────────────────────────────
sendMsg({ type: 'GET_STATUS' }, (res) => {
  if (res) renderFull(res);
});
