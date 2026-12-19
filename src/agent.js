// A scripted demo of a grounded agent. Nothing here calls a model: it shows the
// order of work (search, tool, answer, hand over) and why syncing matters.
export function startAgent(root, { reducedMotion }) {
  const log = root.querySelector('.chat-log');
  const ask = root.querySelector('.chat-ask');
  const sync = root.querySelector('[data-sync]');
  let synced = false, busy = false, askedClaim = false;

  const wait = (ms) => new Promise((r) => setTimeout(r, reducedMotion ? 0 : ms));
  const add = (cls, text, tag = 'p') => {
    const el = document.createElement(tag);
    el.className = cls;
    if (text) el.textContent = text;
    log.append(el);
    log.scrollTop = log.scrollHeight;
    return el;
  };

  const questions = {
    'How long do I have to file a travel claim?': () => {
      askedClaim = true;
      return synced
        ? [['Searched approved documents', 'Found the travel policy, updated today'], 'You have 45 days from the end of your trip. The policy changed today, it used to be 30.']
        : [['Searched approved documents', 'Found the travel policy, synced 3 days ago'], 'You have 30 days from the end of your trip.', 'The policy changed this morning, and the agent hasn\u2019t seen it yet. Press Sync knowledge, then ask again.'];
    },
    'Where is request 1042?': () => [['No document can answer this', 'Called a tool: look up request 1042'], 'Request 1042 is in billing setup. The lab account is already finished.'],
    'Can you approve my claim?': () => [['Checked what I\u2019m allowed to do', 'Approvals belong to a person', 'Sent a summary to your manager'], 'I can\u2019t approve claims. I\u2019ve sent yours to your manager with the details filled in, so it only needs a yes or no.'],
  };

  const lock = (on) => {
    busy = on;
    ask.querySelectorAll('button').forEach((b) => { b.disabled = on; });
    sync.disabled = on || synced;
  };

  async function run(question) {
    if (busy) return;
    lock(true);
    add('msg me', question);
    const [steps, answer, note] = questions[question]();
    const list = add('trace', '', 'ul');
    for (const step of steps) {
      await wait(350);
      const li = document.createElement('li');
      li.textContent = step; li.className = 'wait';
      list.append(li); log.scrollTop = log.scrollHeight;
      await wait(650);
      li.className = '';
    }
    await wait(250);
    add('msg bot', answer);
    if (note) { await wait(700); add('msg note', note); }
    lock(false);
  }

  for (const q of Object.keys(questions)) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = q;
    b.addEventListener('click', () => run(q));
    ask.append(b);
  }

  sync.addEventListener('click', async () => {
    if (busy || synced) return;
    lock(true);
    sync.textContent = 'Syncing';
    const list = add('trace', '', 'ul');
    for (const step of ['Copied changed documents to the storage bucket', 'Refreshed the search index']) {
      const li = document.createElement('li');
      li.textContent = step; li.className = 'wait';
      list.append(li); log.scrollTop = log.scrollHeight;
      await wait(800);
      li.className = '';
    }
    synced = true;
    sync.textContent = 'Knowledge is current';
    add('msg note', askedClaim ? 'Done. Ask about the travel claim again.' : 'Done. The agent now has today\u2019s travel policy.');
    lock(false);
  });

  add('msg bot', 'Ask me something below. I\u2019ll show you what I check before I answer.');
}
