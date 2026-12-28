// Billdesk's page. Holds the bills, the reading queue and which screen is showing.
import { useCallback, useEffect, useRef, useState } from '/vendor/hooks.js';
import { html, render, tip, Icon, ThemeButton, Tips } from './ui.js';
import { askAI, connection, findWords, getSamples, getStatus, readPhoto } from './api.js';
import { ConnectButton, ConnectPanel } from './connect.js';
import { BillScreen } from './bill.js';
import { Reading, Results, Welcome } from './start.js';
import { forgetBill, saveBill, savedBills } from './saved.js';
import { PLACES, placesOn } from '../core/places.js';
import { billId, billsNeeded, isBillPhoto, makeResults, templatesFor } from '../core/results.js';
import { parseCsv } from '../core/csv.js';

const AT_ONCE = 3,
  newId = () => crypto.randomUUID?.() ?? String(Math.random()).slice(2);
const isPhoto = (file) => file.type.startsWith('image/') || isBillPhoto(file.name);

function App() {
  const [ai, setAi] = useState(connection),
    [notice, setNotice] = useState(''),
    [items, setItems] = useState([]),
    [jobs, setJobs] = useState([]);
  const [screen, showScreen] = useState('start'),
    [current, setCurrent] = useState(null),
    [set, setSet] = useState(null);
  const [keyOpen, setKeyOpen] = useState(false),
    [find, setFind] = useState(''),
    [menu, setMenu] = useState(false),
    [side, setSide] = useState(true);
  const working = useRef(new Set());

  useEffect(() => {
    getStatus().then(setAi, () => {}); // Without an answer there is no .env key to use, and people can still add their own.
    savedBills().then((saved) =>
      setItems((now) => [
        ...saved.map((i) => ({ ...i, src: i.photo ? URL.createObjectURL(i.photo) : i.url })),
        ...now.filter((i) => !saved.some((s) => s.id === i.id))
      ])
    );
  }, []);
  // Each screen is a step in the browser's history, so Back goes to the screen before and doesn't leave the app.
  const setScreen = (name) => {
    setNotice('');
    showScreen(name);
    if (history.state?.screen !== name) history.pushState({ screen: name }, '');
  };
  useEffect(() => {
    history.replaceState({ screen: 'start' }, '');
    const back = (e) => showScreen(e.state?.screen ?? 'start');
    addEventListener('popstate', back);
    return () => removeEventListener('popstate', back);
  }, []);
  // A photo dropped beside the box would otherwise replace the app with the photo.
  useEffect(() => {
    const over = (e) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    };
    const drop = (e) => {
      if (e.defaultPrevented || !e.dataTransfer?.files.length) return;
      e.preventDefault();
      if (screen === 'start') addFiles(e.dataTransfer.files);
    };
    addEventListener('dragover', over);
    addEventListener('drop', drop);
    return () => {
      removeEventListener('dragover', over);
      removeEventListener('drop', drop);
    };
  }, [screen]);
  useEffect(() => {
    scrollTo(0, 0);
    document.querySelectorAll('.two, .bill, .ans').forEach((part) => {
      part.scrollTop = 0;
    });
  }, [screen, current]);

  const update = useCallback(
    (id, part) =>
      setItems((now) =>
        now.map((i) => {
          if (i.id !== id) return i;
          const next = { ...i, ...(typeof part === 'function' ? part(i) : part) };
          saveBill(next);
          return next;
        })
      ),
    []
  );
  const setJob = (id, part) => setJobs((now) => now.map((j) => (j.id === id ? { ...j, ...part } : j)));

  const read = async (job) => {
    working.current.add(job.id);
    setJob(job.id, { state: 'reading' });
    try {
      const { bill, width, height } = await readPhoto(job.file);
      const item = {
        id: newId(),
        added: Date.now(),
        name: job.name,
        photo: job.file,
        src: job.src,
        width,
        height,
        bill,
        read: bill
      };
      setItems((now) => [...now, item]);
      saveBill(item);
      setJob(job.id, { state: 'done', item: item.id });
      // Highlights come after, so nobody waits for them.
      findWords(job.file).then(
        (words) => update(item.id, { places: placesOn(bill, words) }),
        () => {}
      );
    } catch (error) {
      if (['no_key', 'bad_key'].includes(error.code)) {
        setAi((s) => ({ ...s, connected: false }));
        setJob(job.id, { state: 'waiting' });
        if (error.code === 'bad_key') setKeyOpen(true);
      } else setJob(job.id, { state: 'failed', code: error.code, message: error.message });
    }
    working.current.delete(job.id);
  };
  // Start waiting bills whenever there is room and an AI to read them.
  useEffect(() => {
    if (!ai?.connected) return;
    for (const job of jobs
      .filter((j) => j.state === 'waiting' && !working.current.has(j.id))
      .slice(0, Math.max(0, AT_ONCE - working.current.size)))
      read(job);
  }, [ai, jobs]);

  const toJob = (file) => ({
    id: newId(),
    name: file.name,
    file,
    src: URL.createObjectURL(file),
    ...(isPhoto(file)
      ? { state: 'waiting' }
      : { state: 'failed', src: '', code: 'bad_file', message: 'This isn’t a photo. Add a JPG or PNG.' })
  });
  const addFiles = (files) => {
    if (files.length) {
      setJobs([...files].map(toJob));
      setSet(null);
      setScreen('reading');
    }
  };
  const replace = (id, file) =>
    setJobs((now) => now.map((j) => (j.id === id ? { ...toJob(file), id, ...(set && { name: j.name }) } : j)));
  // A bill saved before Billdesk could find as much on a photo is looked at again when it is opened. Nothing is read by the AI.
  const looked = useRef(new Set()),
    shown = screen === 'bills' ? (items.find((i) => i.id === current) ?? items[0]) : null;
  useEffect(() => {
    if (
      !shown ||
      shown.places?.version === PLACES ||
      looked.current.has(shown.id) ||
      (shown.photo && shown.added > Date.now() - 60000)
    )
      return;
    looked.current.add(shown.id);
    const places = shown.photo
      ? findWords(shown.photo).then((words) => placesOn(shown.bill, words))
      : getSamples().then((list) => list.find((s) => `sample-${s.id}` === shown.id)?.places);
    places.then(
      (found) => found && update(shown.id, { places: found }),
      () => {}
    );
  }, [shown?.id]);
  const samples = async () => {
    try {
      const list = (await getSamples()).map((s) => ({
        ...s,
        id: `sample-${s.id}`,
        added: 0,
        url: `/samples/${s.name}`,
        src: `/samples/${s.name}`,
        read: s.bill
      }));
      const have = new Set((await savedBills()).map((i) => i.id)); // these may hold someone's corrections
      setItems((now) => [...list.filter((s) => !now.some((i) => i.id === s.id)), ...now]);
      list.filter((s) => !have.has(s.id)).forEach(saveBill);
      setCurrent(list[0].id);
      setScreen('bills');
    } catch (e) {
      setNotice(e.message);
    }
  };
  const remove = (id) => {
    forgetBill(id);
    setItems((now) => now.filter((i) => i.id !== id));
    if (items.length < 2) setScreen('start');
  };
  const forgetAll = () => {
    items.forEach((i) => forgetBill(i.id));
    setItems([]);
  };
  const openBills = () => {
    const last = jobs.find((j) => j.item);
    setCurrent(last?.item ?? items[0]?.id);
    setScreen('bills');
  };

  const pickFolder = async (files) => {
    const photos = Object.fromEntries(files.filter((f) => isBillPhoto(f.name)).map((f) => [billId(f.name), f])),
      text = (name) => files.find((f) => f.name === name)?.text();
    if (!Object.keys(photos).length) throw new Error('There are no bill photos in this folder.');
    const templates = templatesFor(Object.keys(photos), {
        level1: await text('level1.csv'),
        level2: await text('level2.csv')
      }),
      ids = billsNeeded(templates),
      missing = ids.filter((id) => !photos[id]);
    if (missing.length)
      throw new Error(`These bills are in the CSV files but have no photo in the folder: ${missing.join(', ')}.`);
    setSet({ templates, ids, rows: [templates.level1, templates.level2].map((t) => parseCsv(t).length - 1) });
    setJobs(ids.map((id) => ({ ...toJob(photos[id]), bill: id })));
  };
  // The files use each bill exactly as the AI read it, so running it again gives the same kind of result.
  const makeFiles = () =>
    makeResults(
      set.templates,
      Object.fromEntries(jobs.map((j) => [j.bill, items.find((i) => i.id === j.item).read])),
      askAI
    );

  const bills = screen === 'bills' && items.length > 0,
    connect = () => {
      setKeyOpen(true);
      scrollTo({ top: 0 });
    };
  const home = (e) => {
    e?.preventDefault();
    setScreen('start');
    setSet(null);
    setJobs((now) => now.filter((j) => j.state === 'reading'));
  };
  return html`<div class="v" style=${bills ? '' : 'display: flex; flex-direction: column'}>
    <header class="top">
      ${bills && html`<button type="button" class="sb" onClick=${() => setSide(!side)} aria-expanded=${side} aria-controls="ls" aria-label=${side ? 'Shrink the bill list' : 'Show the full bill list'} ...${tip(side ? 'Shrink the bill list' : 'Show the full bill list')}><${Icon} name="side" size="18" /></button>`}
      <a href="/" class="wm" onClick=${home}>Billdesk</a>
      ${bills && html`<label class="sr" style="display: block; position: relative"><span class="hid">Search bills</span><${Icon} name="search" color="var(--faint)" style="position: absolute; left: 12px; top: 14px" /><input type="search" class="in" value=${find} onInput=${(e) => setFind(e.target.value)} placeholder="Search bills" style="padding-left: 36px" /></label><button type="button" class="b mb" onClick=${() => setMenu(!menu)} aria-expanded=${menu} aria-controls="ls">All bills</button>`}
      <${ThemeButton} /><${ConnectButton} ai=${ai} open=${keyOpen} onToggle=${() => setKeyOpen(!keyOpen)} />
      ${keyOpen && html`<${ConnectPanel} ai=${ai} onChange=${setAi} onClose=${() => setKeyOpen(false)} />`}
      ${bills ? html`<button type="button" class="p" onClick=${home}>Add bills</button>` : items.length > 0 && html`<button type="button" class="b" onClick=${openBills}>Open my bills</button>`}
    </header>
    <${Tips} /> ${
      bills
        ? html`<${BillScreen}
            items=${items}
            current=${current}
            ai=${ai}
            find=${find}
            menu=${menu}
            side=${side}
            setSide=${setSide}
            onPick=${(id) => {
              setCurrent(id);
              setMenu(false);
            }}
            onChange=${update}
            onRemove=${remove}
            onConnect=${connect}
          />`
        : html`<main
            key=${screen}
            class="fade"
            style="flex: 1; width: 100%; max-width: 680px; margin: 0 auto; padding: clamp(40px, 9vh, 96px) 20px 48px"
          >
            ${
              screen === 'reading' && jobs.length
                ? html`<${Reading}
                    jobs=${jobs}
                    items=${items}
                    ai=${ai}
                    onConnect=${connect}
                    onRetry=${(id) => setJob(id, { state: 'waiting' })}
                    onReplace=${replace}
                    onOpen=${openBills}
                    onReset=${home}
                  />`
                : screen === 'folder'
                  ? html`<${Results}
                      set=${set}
                      jobs=${jobs}
                      items=${items}
                      ai=${ai}
                      onPick=${pickFolder}
                      onFiles=${makeFiles}
                      onConnect=${connect}
                      onRetry=${(id) => setJob(id, { state: 'waiting' })}
                      onReplace=${replace}
                      onOpen=${openBills}
                      onBack=${home}
                    />`
                  : html`<${Welcome}
                      notice=${notice}
                      saved=${items.length}
                      onForget=${forgetAll}
                      onFiles=${addFiles}
                      onSamples=${samples}
                      onFolder=${() => {
                        setSet(null);
                        setJobs([]);
                        setScreen('folder');
                      }}
                    />`
            }
          </main>`
    }
  </div>`;
}
const page = document.getElementById('app');
page.textContent = '';
render(html`<${App} />`, page);
