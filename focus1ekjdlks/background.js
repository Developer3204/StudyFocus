// background.js — FocusLens v2 service worker
// Tracks tab switches, active tab time, idle state, and domain visits.
// Exposes session data to popup and website via chrome.storage + messages.

// ─── Config ───────────────────────────────────────────────────────────────────

// URL of your website — the extension opens this when a session is started.
// Change this to your actual production URL when ready.
const WEBSITE_URL = 'https://jyb9s8vft8aqdzwusi14q.superdev.run';

// How long with no mouse/keyboard before marking user as idle (seconds)
const IDLE_THRESHOLD_SEC = 30;

// ─── In-memory session state ──────────────────────────────────────────────────

let session = null;

function emptySession() {
  return {
    sessionId:        crypto.randomUUID(),
    startedAt:        new Date().toISOString(),
    endedAt:          null,

    // ── Tab behaviour ──
    tabSwitchCount:   0,
    tabSwitchEvents:  [], // [{timestamp, fromUrl, toUrl, fromTitle, toTitle}]

    // ── Time accounting (seconds) ──
    totalSeconds:     0,
    activeSeconds:    0,   // user not idle, window focused
    idleSeconds:      0,

    // ── Domain breakdown ──
    // { "github.com": { seconds: 0, visits: 0 }, ... }
    domainTime:       {},

    // ── Window focus ──
    windowBlurCount:  0,
    windowBlurEvents: [], // [{timestamp, durationSeconds}]

    // ── Idle events ──
    idleEvents:       [], // [{timestamp, durationSeconds}]
  };
}

// ─── Tracking state ───────────────────────────────────────────────────────────

let activeTabId    = null;
let activeTabUrl   = null;
let activeTabTitle = null;
let tabFocusStart  = null;
let originTabId    = null; // FOCUS_TAB — the tab the user was on when Start was clicked
let originTabUrl   = null; // URL of the FOCUS_TAB
let originTabTitle = null; // Title of the FOCUS_TAB
let trackingTabId  = null; // the superdev site tab — never triggers distraction

let windowFocused   = true;
let windowBlurStart = null;

let userIdle  = false;
let idleStart = null;

const TICK_ALARM = 'focuslens-tick';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function hostname(url) {
  if (!url) return null;
  if (url.startsWith('chrome://') || url.startsWith('chrome-extension://')) return null;
  try { return new URL(url).hostname.replace(/^www\./, ''); }
  catch { return null; }
}

function nowTS() { return new Date().toTimeString().split(' ')[0]; }

function creditDomain(url, seconds) {
  if (!session || seconds <= 0) return;
  const domain = hostname(url);
  if (!domain) return;
  if (!session.domainTime[domain]) session.domainTime[domain] = { seconds: 0, visits: 0 };
  session.domainTime[domain].seconds += seconds;
}

function flushCurrentTab() {
  if (!session || !activeTabUrl || !tabFocusStart) return;
  const elapsed = Math.round((Date.now() - tabFocusStart) / 1000);
  creditDomain(activeTabUrl, elapsed);
  tabFocusStart = null;
}

async function persist() {
  if (!session) return;
  await chrome.storage.local.set({ focusLensActiveSession: session });
}

async function broadcast() {
  await persist();
  try {
    chrome.runtime.sendMessage({
      type:           'SESSION_UPDATE',
      session,
      originTabUrl,
      originTabTitle,
      isDistracted:   !!(session && activeTabId !== originTabId && activeTabId !== trackingTabId),
    });
  } catch {}
}

// ─── Distraction POST ─────────────────────────────────────────────────────────

async function postDistraction(message) {
  try {
    await fetch(WEBSITE_URL + '/api/distraction', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sessionId:  session?.sessionId || null,
        timestamp:  new Date().toISOString(),
        events:     [message],
      }),
    });
  } catch (e) {
    console.warn('[FocusLens] distraction POST failed:', e.message);
  }
}

// ─── Session lifecycle ────────────────────────────────────────────────────────

async function startSession() {
  session       = emptySession();
  windowFocused = true;
  userIdle      = false;
  idleStart     = null;
  windowBlurStart = null;

  // FOCUS_TAB = the tab the user was on when they clicked Start.
  // We save this BEFORE opening the superdev site.
  const [currentTab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (currentTab) {
    originTabId    = currentTab.id;   // <-- FOCUS_TAB
    originTabUrl   = currentTab.url;
    originTabTitle = currentTab.title;
    activeTabId    = currentTab.id;
    activeTabUrl   = currentTab.url;
    activeTabTitle = currentTab.title;
    tabFocusStart  = Date.now();
    const domain   = hostname(currentTab.url);
    if (domain) session.domainTime[domain] = { seconds: 0, visits: 1 };
  }

  await chrome.alarms.create(TICK_ALARM, { periodInMinutes: 1 / 60 });
  await persist();

  // Open the superdev tracking site in a NEW tab.
  // This tab is intentionally NOT the FOCUS_TAB — switching to/from it
  // should never fire a distraction POST.
  const trackingTab = await chrome.tabs.create({ url: WEBSITE_URL });
  trackingTabId = trackingTab.id;
}

async function endSession() {
  if (!session) return;

  flushCurrentTab();

  if (userIdle && idleStart) {
    const dur = Math.round((Date.now() - idleStart) / 1000);
    session.idleEvents.push({ timestamp: nowTS(), durationSeconds: dur });
  }
  if (!windowFocused && windowBlurStart) {
    const dur = Math.round((Date.now() - windowBlurStart) / 1000);
    session.windowBlurEvents.push({ timestamp: nowTS(), durationSeconds: dur });
  }

  session.endedAt = new Date().toISOString();
  originTabId   = null;
  originTabUrl   = null;
  originTabTitle = null;
  trackingTabId = null;

  // Append to saved list (cap at 100)
  const { focusSessions = [] } = await chrome.storage.local.get('focusSessions');
  focusSessions.push(session);
  await chrome.storage.local.set({
    focusSessions:            focusSessions.slice(-100),
    focusLensActiveSession:   null,
  });

  await chrome.alarms.clear(TICK_ALARM);

  const saved = { ...session };
  session = null;

  try { chrome.runtime.sendMessage({ type: 'SESSION_ENDED', session: saved }); } catch {}
}

// ─── 1-second tick ────────────────────────────────────────────────────────────

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== TICK_ALARM || !session) return;

  session.totalSeconds++;

  if (!userIdle && windowFocused) {
    session.activeSeconds++;
    if (activeTabUrl) creditDomain(activeTabUrl, 1);
  } else {
    session.idleSeconds++;
  }

  await persist();
  try { chrome.runtime.sendMessage({ type: 'SESSION_TICK', session }); } catch {} // no isDistracted — popup must not change banner on tick
});

// ─── Tab: switch ─────────────────────────────────────────────────────────────

chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  if (!session) return;

  flushCurrentTab();

  const prevUrl   = activeTabUrl;
  const prevTitle = activeTabTitle;

  try {
    const tab      = await chrome.tabs.get(tabId);
    activeTabId    = tabId;
    activeTabUrl   = tab.url;
    activeTabTitle = tab.title;
    tabFocusStart  = Date.now();

    session.tabSwitchCount++;

    const domain = hostname(tab.url);
    if (domain) {
      if (!session.domainTime[domain]) session.domainTime[domain] = { seconds: 0, visits: 0 };
      session.domainTime[domain].visits++;
    }

    session.tabSwitchEvents.push({
      timestamp: nowTS(),
      fromUrl:   prevUrl   || null,
      fromTitle: prevTitle || null,
      toUrl:     tab.url   || null,
      toTitle:   tab.title || null,
    });

    if (session.tabSwitchEvents.length > 200) session.tabSwitchEvents.shift();

    // POST distraction only when:
    //   - a session is active
    //   - FOCUS_TAB is known
    //   - user is NOT on the FOCUS_TAB
    //   - user is NOT on the superdev tracking tab (that tab is never a distraction)
    if (
      originTabId  !== null &&
      tabId        !== originTabId &&
      tabId        !== trackingTabId
    ) {
      const distractedTo = hostname(tab.url) || tab.url || 'unknown';
      postDistraction(`User got distracted @{${distractedTo}}`);
    }

    await broadcast();
  } catch (e) {
    console.error('[FocusLens] tab switch error:', e);
  }
});

// ─── Tab: navigation (URL change within same tab) ─────────────────────────────

chrome.tabs.onUpdated.addListener((_tabId, changeInfo, tab) => {
  if (!session || tab.id !== activeTabId) return;
  if (changeInfo.url && changeInfo.url !== activeTabUrl) {
    flushCurrentTab();
    tabFocusStart  = Date.now();
    activeTabUrl   = changeInfo.url;
  }
  if (changeInfo.title) activeTabTitle = changeInfo.title;
});

// ─── Window focus ─────────────────────────────────────────────────────────────

chrome.windows.onFocusChanged.addListener(async (windowId) => {
  if (!session) return;

  if (windowId === chrome.windows.WINDOW_ID_NONE) {
    // User switched away from Chrome entirely
    windowFocused = false;
    windowBlurStart = Date.now();
    session.windowBlurCount++;
    flushCurrentTab();
    await broadcast();
  } else {
    // Chrome regained focus
    if (!windowFocused && windowBlurStart) {
      const dur = Math.round((Date.now() - windowBlurStart) / 1000);
      session.windowBlurEvents.push({ timestamp: nowTS(), durationSeconds: dur });
      windowBlurStart = null;
    }
    windowFocused = true;
    tabFocusStart = Date.now();
    await broadcast();
  }
});

// ─── Idle detection ───────────────────────────────────────────────────────────

chrome.idle.setDetectionInterval(IDLE_THRESHOLD_SEC);

chrome.idle.onStateChanged.addListener(async (state) => {
  if (!session) return;

  if ((state === 'idle' || state === 'locked') && !userIdle) {
    userIdle  = true;
    idleStart = Date.now();
    flushCurrentTab();
    await broadcast();

  } else if (state === 'active' && userIdle) {
    if (idleStart) {
      const dur = Math.round((Date.now() - idleStart) / 1000);
      session.idleEvents.push({ timestamp: nowTS(), durationSeconds: dur });
      idleStart = null;
    }
    userIdle      = false;
    tabFocusStart = Date.now();
    await broadcast();
  }
});

// ─── Message handler ──────────────────────────────────────────────────────────

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {

  if (msg.type === 'START_SESSION') {
    startSession().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'END_SESSION') {
    endSession().then(() => sendResponse({ ok: true }));
    return true;
  }

  if (msg.type === 'GET_STATUS') {
    sendResponse({
      active:         !!session,
      session:        session        || null,
      originTabId:    originTabId    || null,
      originTabUrl:   originTabUrl   || null,
      originTabTitle: originTabTitle || null,
      isDistracted:   !!(session && activeTabId !== originTabId && activeTabId !== trackingTabId),
    });
    return true;
  }

  if (msg.type === 'GET_ALL_SESSIONS') {
    chrome.storage.local.get('focusSessions', (res) => {
      sendResponse({ sessions: res.focusSessions || [] });
    });
    return true;
  }

  if (msg.type === 'CLEAR_SESSIONS') {
    chrome.storage.local.remove('focusSessions', () => sendResponse({ ok: true }));
    return true;
  }
});

// ─── Restore session on service worker restart ────────────────────────────────
// MV3 service workers can be killed mid-session; we reload state from storage.

(async () => {
  const { focusLensActiveSession } = await chrome.storage.local.get('focusLensActiveSession');
  if (focusLensActiveSession) {
    session       = focusLensActiveSession;
    tabFocusStart = Date.now();
    const existing = await chrome.alarms.get(TICK_ALARM);
    if (!existing) {
      await chrome.alarms.create(TICK_ALARM, { periodInMinutes: 1 / 60 });
    }
    console.log('[FocusLens] Restored active session:', session.sessionId);
  }
})();
