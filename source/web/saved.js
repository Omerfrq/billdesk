// Keeps read bills in this browser, so a refresh doesn't mean reading (and paying for) them again.
// If the browser blocks storage, the app still works and only forgets on refresh.
const open = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open('billdesk', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('bills', { keyPath: 'id' });
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
async function run(mode, work) {
  try {
    const db = await open();
    return await new Promise((resolve, reject) => {
      const request = work(db.transaction('bills', mode).objectStore('bills'));
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    }).finally(() => db.close());
  } catch {
    return null;
  }
}
export const savedBills = async () =>
  ((await run('readonly', (s) => s.getAll())) ?? []).sort((a, b) => a.added - b.added);
export const saveBill = ({ src, ...item }) => run('readwrite', (s) => s.put(item));
export const forgetBill = (id) => run('readwrite', (s) => s.delete(id));
