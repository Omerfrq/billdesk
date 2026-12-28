// The first screen: add bills, watch them being read, or turn a folder into the two results files.
import { useState } from '/vendor/hooks.js';
import { html, Dot, Logo, Twice, Fragment } from './ui.js';
import { openPoints, status, title, toConfirm } from './view.js';
import { pkr } from '../core/format.js';

const H1 = ({ children }) =>
  html`<h1 aria-live="polite" style="font-size: 34px; line-height: 1.15; font-weight: 500; letter-spacing: -.03em">
    ${children}
  </h1>`;
const Sub = ({ children }) => html`<p class="g" style="margin-top: 8px; font-size: 16px">${children}</p>`;

export function Welcome({ notice, saved, onForget, onFiles, onSamples, onFolder }) {
  const [over, setOver] = useState(false);
  const drop = (e) => {
    e.preventDefault();
    setOver(false);
    if (e.dataTransfer.files.length) onFiles(e.dataTransfer.files);
  };
  return html`<${Fragment}
    ><h1
      style="font-size: clamp(34px, 5.4vw, 50px); line-height: 1.1; font-weight: 500; letter-spacing: -.035em; text-align: center; text-wrap: balance"
    >
      Understand any electricity bill, then reply
    </h1>
    <p class="g" style="margin-top: 16px; font-size: 17px; text-align: center; text-wrap: balance">
      Add a photo or scan. Billdesk reads it, checks the numbers and drafts an answer for your customer.
    </p>
    <label
      class=${over ? 'dz over' : 'dz'}
      onDragOver=${(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave=${() => setOver(false)}
      onDrop=${drop}
      style="margin-top: 36px"
      ><input
        type="file"
        multiple
        accept="image/*"
        class="fi"
        onChange=${(e) => {
          onFiles(e.target.files);
          e.target.value = '';
        }}
      /><span class="p" aria-hidden="true">Choose bills</span
      ><span style="margin-top: 14px; font-size: 15px">or drop them here</span
      ><span class="g" style="font-size: 13px; margin-top: 2px">JPG or PNG, one or many at a time</span></label
    >
    <div
      style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 14px 24px; margin-top: 20px"
    >
      <div class="row" style="gap: 10px">
        ${['KE', 'LESCO', 'IESCO'].map((p) => html`<${Logo} provider=${p} size="34" radius="9" />`)}<span class="g"
          >KE, LESCO and IESCO bills</span
        >
      </div>
      <button type="button" class="b" onClick=${onSamples}>Try sample bills</button>
    </div>
    <p role="alert" class="err" style=${notice ? 'margin-top: 12px' : ''}>${notice}</p>
    <div
      style="display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 12px 24px; margin-top: 28px; padding-top: 20px; border-top: 1px solid var(--line)"
    >
      <div style="flex: 1 1 300px">
        <div style="font-size: 15px; font-weight: 500">Entering the challenge?</div>
        <div class="g">Turn a folder of bills into level1.csv and level2.csv.</div>
      </div>
      <button type="button" class="b" onClick=${onFolder}>Make results files</button>
    </div>
    <p class="g" style="margin-top: 28px; font-size: 13px">
      Photos go to the AI you connect. Billdesk keeps your bills only in this
      browser.${saved > 0 && html` <${Twice} ask=${`Remove ${saved === 1 ? 'the saved bill' : `all ${saved} saved bills`}`} sure="Click again to remove" onYes=${onForget} />`}
    </p><//
  >`;
}

const NEW_PHOTO = ['blurry', 'not_a_bill', 'bad_file', 'too_large', 'refused'];
const NeedKey = ({ onConnect }) =>
  html`<div
    role="alert"
    class="row"
    style="flex-wrap: wrap; gap: 12px 16px; margin-top: 24px; padding: 16px 18px; border: 1px solid var(--line); border-radius: 14px"
  >
    <${Dot} kind="look" />
    <div style="flex: 1 1 260px">
      <div style="font-size: 15px; font-weight: 500">Connect your AI to read these</div>
      <div class="g">Your bills stay here while you add the key.</div>
    </div>
    <button type="button" class="p" onClick=${onConnect}>Connect AI</button>
  </div>`;

function JobRow({ job, item, onRetry, onReplace }) {
  const row = (picture, name, note, end) =>
    html`<div
      key=${item ? 'read' : job.state}
      class="row fade"
      style="min-height: 66px; padding: 10px 0; border-top: 1px solid var(--line)"
    >
      ${picture}<span style="flex: 1; min-width: 0; line-height: 1.4"
        ><span style="display: block; font-size: 15px; font-weight: 500; overflow-wrap: anywhere">${name}</span
        ><span class="g">${note}</span></span
      >${end}
    </div>`;
  if (item) {
    const { payable } = item.bill,
      review = status(item) === 'review' || openPoints(item) > 0;
    return row(
      html`<${Logo} provider=${item.bill.provider} size="36" />`,
      title(item),
      payable === null ? 'Amount not readable' : payable < 0 ? `${pkr(-payable)} in credit` : pkr(payable),
      html`<span style=${`font-weight: 500; color: ${review ? 'var(--ink)' : 'var(--grey)'}`}
        >${status(item) === 'review' ? 'Needs review' : review ? 'Confirm a reading' : 'Ready'}</span
      >`
    );
  }
  const thumb = html`<span
    aria-hidden="true"
    style=${`flex: none; width: 36px; height: 36px; border-radius: 10px; background: var(--on) ${job.src ? `url("${job.src}") top / cover` : ''}`}
  ></span>`;
  if (job.state === 'reading')
    return row(
      thumb,
      job.name,
      html`<span class="hid">Reading the bill</span
        ><span aria-hidden="true" class="sk" style="width: 96px; height: 11px; margin: 5px 0"></span>`,
      html`<span aria-hidden="true" class="sk" style="width: 64px; height: 12px"></span>`
    );
  if (job.state !== 'failed') return row(thumb, job.name, 'Waiting');
  return row(
    thumb,
    job.name,
    job.message,
    NEW_PHOTO.includes(job.code)
      ? html`<label class="b" style="position: relative; cursor: pointer"
          >New photo<input
            type="file"
            accept="image/*"
            aria-label=${`Choose a new photo for ${job.name}`}
            class="fi"
            onChange=${(e) => e.target.files[0] && onReplace(job.id, e.target.files[0])}
        /></label>`
      : html`<button type="button" class="b" onClick=${() => onRetry(job.id)}>Try again</button>`
  );
}

export function Reading({ jobs, items, ai, onConnect, onRetry, onReplace, onOpen, onReset }) {
  const read = jobs.filter((j) => j.state === 'done').length,
    failed = jobs.filter((j) => j.state === 'failed'),
    total = jobs.length,
    busy = read + failed.length < total,
    stuck = busy && !ai.connected;
  return html`<${Fragment}
    ><${H1}
      >${stuck ? `${total} ${total === 1 ? 'bill' : 'bills'} added` : busy ? `Reading bill ${Math.min(read + failed.length + 1, total)} of ${total}` : `${read} of ${total} ${total === 1 ? 'bill' : 'bills'} read`}<//
    >
    ${!stuck && html`<${Sub}>${busy ? 'This can take up to a minute per bill.' : failed.length ? `${failed.length === 1 ? 'One bill needs' : `${failed.length} bills need`} another try.` : 'All the numbers were checked as well.'}<//>`}
    ${stuck && html`<${NeedKey} onConnect=${onConnect} />`}
    <div style="margin-top: 28px; border-bottom: 1px solid var(--line)">
      ${jobs.map((job) => html`<${JobRow} key=${job.id} job=${job} item=${job.state === 'done' && items.find((i) => i.id === job.item)} onRetry=${onRetry} onReplace=${onReplace} />`)}
    </div>
    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 24px">
      ${read > 0 && html`<button type="button" class="p" onClick=${onOpen}>Open bills</button>`}<button
        type="button"
        class="b"
        onClick=${onReset}
      >
        Add different bills
      </button>
    </div><//
  >`;
}

const download = (name, text) => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};

export function Results({ set, jobs, items, ai, onPick, onFiles, onConnect, onRetry, onReplace, onOpen, onBack }) {
  const [state, setState] = useState({ busy: '', error: '', saved: '' });
  if (!set)
    return html`<${Fragment}
      ><${H1}>Make the two results files<//
      ><${Sub}>Billdesk reads every bill in the folder and answers the 12 questions for each one.<//>
      <label class="dz" style="margin-top: 28px"
        ><input
          type="file"
          webkitdirectory
          multiple
          class="fi"
          onChange=${async (e) => {
            const files = [...e.target.files];
            e.target.value = '';
            setState({ busy: '', saved: '', error: '' });
            try {
              await onPick(files);
            } catch (error) {
              setState({ busy: '', saved: '', error: error.message });
            }
          }}
        /><span class="p" aria-hidden="true">Choose folder</span
        ><span class="g" style="margin-top: 14px; padding: 0 20px; text-align: center"
          >It should hold the bills and the two blank CSV files</span
        ></label
      >
      <p role="alert" class="err" style="margin-top: 12px">${state.error}</p>
      <button type="button" class="b" onClick=${onBack} style="margin-top: 12px">Back</button><//
    >`;
  const total = jobs.length,
    read = jobs.filter((j) => j.state === 'done').length,
    failed = jobs.filter((j) => j.state === 'failed'),
    done = read === total,
    busy = read + failed.length < total,
    stuck = busy && !ai.connected,
    rows = set.rows;
  const doubtful = done
    ? jobs.map((j) => items.find((i) => i.id === j.item)).filter((i) => i && toConfirm(i).length)
    : [];
  const save = async (name) => {
    setState({ busy: name, error: '', saved: '' });
    try {
      download(name, (await onFiles())[name]);
      setState({ busy: '', error: '', saved: `Saved ${name}.` });
    } catch (error) {
      setState({ busy: '', saved: '', error: error.message ?? 'The file could not be made. Try again.' });
    }
  };
  return html`<${Fragment}
    ><${H1}
      >${done ? 'Both files are ready' : stuck ? `${total} bills found` : busy ? `Reading bill ${read + failed.length + 1} of ${total}` : `${read} of ${total} bills read`}<//
    >
    <${Sub}
      >${done ? `${total} bills read and ${rows[1]} questions answered.` : busy ? 'Keep this page open until it finishes.' : 'The files need every bill, so try the others again.'}<//
    >
    ${stuck && html`<${NeedKey} onConnect=${onConnect} />`}
    <div
      role="progressbar"
      aria-label="Bills read"
      aria-valuemin="0"
      aria-valuemax=${total}
      aria-valuenow=${read}
      style="height: 6px; margin-top: 26px; border-radius: 3px; background: var(--line); overflow: hidden"
    >
      <div
        style=${`height: 6px; width: ${(read / total) * 100}%; border-radius: 3px; background: var(--blue); transition: width .3s`}
      ></div>
    </div>
    <div style="margin-top: 26px; border-bottom: 1px solid var(--line)">
      ${[
        ['level1.csv', 'Bill details'],
        ['level2.csv', 'Answers']
      ].map(
        ([name, what], i) =>
          html`<div class="row" style="min-height: 76px; border-top: 1px solid var(--line)">
            <span style="flex: 1; min-width: 0; line-height: 1.4"
              ><span style="display: block; font-size: 15px; font-weight: 500">${name}</span
              ><span class="g"
                >${`${what}, ${done ? '' : `${Math.round((read / total) * rows[i])} of `}${rows[i]} rows`}</span
              ></span
            >${done && html`<button type="button" class="b" aria-label=${`Download ${name}`} disabled=${!!state.busy} onClick=${() => save(name)}>${state.busy === name ? 'Making it' : 'Download'}</button>`}
          </div>`
      )}
    </div>
    ${failed.length > 0 && html`<div style="margin-top: 20px; border-bottom: 1px solid var(--line)">${failed.map((job) => html`<${JobRow} key=${job.id} job=${job} onRetry=${onRetry} onReplace=${onReplace} />`)}</div>`}
    ${
      doubtful.length > 0 &&
      html`<div style="display: flex; gap: 10px; margin-top: 20px">
        <${Dot} kind="look" />
        <div>
          <div style="font-weight: 500">
            ${doubtful.length === 1 ? 'One bill was hard to read' : `${doubtful.length} bills were hard to read`}
          </div>
          <div class="g">
            ${`Look at ${doubtful
              .map(
                (i) =>
                  `${i.name.replace(/\.[^.]+$/, '')} (${toConfirm(i)
                    .map((u) => u.name.toLowerCase())
                    .join(', ')})`
              )
              .join(', ')} before you submit.`}
          </div>
        </div>
      </div>`
    }
    <p role=${state.error ? 'alert' : 'status'} class=${state.error ? 'err' : 'g'} style="margin-top: 16px">
      ${state.error || state.saved}
    </p>
    <div style="display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px">
      ${read > 0 && html`<button type="button" class="b" onClick=${onOpen}>Open bills</button>`}<button
        type="button"
        class="b"
        onClick=${onBack}
      >
        Back
      </button>
    </div><//
  >`;
}
