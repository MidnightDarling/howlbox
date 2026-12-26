// Asks muse.ai how much of the week is used, as its own settings page does. Run as the body of a function, in a world
// of its own inside a page of muse.ai, by panel_muse_web.py. It hands back figures and never what else the answer holds.
//
// Muse has no published way to ask. Its page calls an action by an id that changes with every release of the page, so the
// id is looked up by the action's name in the page's scripts, once, and handed back to be used until it is refused.
const PATIENCE = 20000;
const AT_ONCE = 8;
const MOST = 192;
const ACTION = /"([0-9a-f]{40,})",[^"]{0,200}"fetchSubscriptionAction"/;
const CHUNK = /static\/(?:immutable\/)?chunks\/[\w~.-]+\.js/g;

// The page may have changed since it was looked at. On no other site is anything asked.
if (location.origin !== 'https://muse.ai') return { failed: 'led elsewhere' };

const until = AbortSignal.timeout(PATIENCE);
const chunks = (text) => [...new Set(text.match(CHUNK) ?? [])].map((path) => `/_next/${path}`);

/** Whether an answer says that nobody is signed in: it leads away to the sign-in page, or is refused. */
const refused = (answer) => answer.type === 'opaqueredirect' || answer.status === 401 || answer.status === 403;

async function read(path) {
  try {
    const answer = await fetch(path, { credentials: 'omit', signal: until });
    return answer.ok ? await answer.text() : '';
  } catch (error) {
    if (until.aborted) throw error;
    return '';
  }
}

/** The action's id out of these scripts, or null. `seen` is told each script's text. */
async function among(paths, seen = () => {}) {
  for (let at = 0; at < paths.length; at += AT_ONCE) {
    const texts = await Promise.all(paths.slice(at, at + AT_ONCE).map(read));
    const found = texts.map((text) => ACTION.exec(text)?.[1]).find(Boolean);
    if (found) return found;
    texts.forEach(seen);
  }
  return null;
}

async function lookUp() {
  const page = await fetch('/', { credentials: 'same-origin', redirect: 'manual', signal: until });
  if (refused(page)) return { signedOut: true };
  if (!page.ok) return { failed: `page ${page.status}` };
  const text = await page.text();
  if (/"prelude":\{"user":\{"kind":"loggedOut"/.test(text.replace(/\\+"/g, '"'))) return { signedOut: true };
  // The action is in a script of the page, or in one of those that the page loads only for its settings.
  const [paths, later] = [chunks(text).slice(0, MOST), new Set()];
  const found = await among(paths, (script) => { if (/Settings/.test(script)) chunks(script).forEach((path) => later.add(path)); });
  const id = found ?? await among([...later].filter((path) => !paths.includes(path)).slice(0, MOST));
  return id ? { id } : { failed: 'no action' };
}

const ask = (id) => fetch('/', {
  method: 'POST', credentials: 'same-origin', redirect: 'manual', signal: until,
  headers: { accept: 'text/x-component', 'next-action': id, 'content-type': 'text/plain;charset=UTF-8' },
  body: '[{"includeAgreement":false}]',
});

/** The row of the answer that tells of the subscription. */
function subscription(text) {
  for (const line of text.split('\n')) {
    try {
      const row = JSON.parse(/^[0-9a-f]+:(\{.*\})\s*$/.exec(line)?.[1] ?? 'null');
      if (row?.success === true && row.subscription) return row.subscription;
    } catch { /* A row of another kind. */ }
  }
  return null;
}

let id = known;
let answer = id ? await ask(id) : null;
if (answer && refused(answer)) return { signedOut: true };
if (!answer || [400, 404, 409].includes(answer.status)) {
  const looked = await lookUp();
  if (!looked.id) return looked;
  id = looked.id;
  answer = await ask(id);
  if (refused(answer)) return { signedOut: true };
}
if (!answer.ok) return { failed: `answer ${answer.status}` };
const told = subscription(await answer.text());
if (!told) return { failed: 'unknown answer' };
return { id, state: told.usage?.state ?? null, used: told.usage?.percentUsed ?? null, resetsAt: told.usage?.resetsAt ?? null };
