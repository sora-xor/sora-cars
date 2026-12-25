// The optional dev launcher installs this route before Vite's CORS middleware.
// The production bundle and an ordinary dev server keep the offline handoff.
export const localRequester = import.meta.env?.STOCK_LOCAL_REQUESTER === true;

export function requestLocally(panel: HTMLElement, args: string[], onSigned: (hash: string) => void) {
  const controller = new AbortController();
  const { signal } = controller;
  const dialog = panel.closest('dialog')!;
  const message = panel.querySelector('output')!;
  const terms = panel.querySelector('p')!;
  const image = panel.querySelector('img')!;
  const clearQr = () => { image.hidden = true; image.removeAttribute('src'); };
  const observer = new MutationObserver(() => {
    if (!dialog.open || !panel.isConnected) cancel();
  });
  function cancel() {
    controller.abort();
    clearQr();
    observer.disconnect();
  }
  observer.observe(dialog, { attributes: true, attributeFilter: ['open'], childList: true, subtree: true });
  dialog.addEventListener('close', cancel, { signal, once: true });
  window.addEventListener('pagehide', cancel, { signal, once: true });
  panel.hidden = false;
  terms.textContent = '';
  message.textContent = 'Checking signed history and payout…';
  panel.scrollIntoView({ block: 'nearest' });
  return (async () => {
    let signed = args[0] === 'receipt' || args[0] === 'verify';
    try {
      const res = await fetch('/__stock/request', {
        method: 'POST', redirect: 'error', mode: 'same-origin', credentials: 'omit', cache: 'no-store', signal,
        headers: { 'Content-Type': 'application/json', 'X-Sora-Stock': '1' }, body: JSON.stringify(args),
      });
      if (res.status === 409) {
        message.textContent = 'Another request is active. Check that request before trying again.';
        return;
      }
      if (!res.ok || !res.body || res.headers.get('content-type') !== 'application/x-ndjson') throw new Error();
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let pending = '';
      for (;;) {
        const { done, value } = await reader.read();
        if (done) throw new Error();
        pending += value;
        if (pending.length > 512 * 1024) throw new Error();
        let newline;
        while ((newline = pending.indexOf('\n')) !== -1) {
          signal.throwIfAborted();
          const row = JSON.parse(pending.slice(0, newline));
          pending = pending.slice(newline + 1);
          switch (row.stage) {
            case 'checking': break;
            case 'review':
              terms.textContent = args[0] === 'settle'
                ? `Block ${row.height} · ${row.pool} XOR pool · ${row.winners?.length ? 'Winning slots ' + row.winners.join(', ') : 'Refund'}`
                : `Block ${row.height} · ${row.amount} XOR outstanding for slot ${args[4]}`;
              break;
            case 'pair':
              if (signed || !/^data:image\/png;base64,[A-Za-z0-9+/]+=*$/u.test(row.png)) throw new Error();
              image.src = row.png;
              image.hidden = false;
              message.textContent = 'Keep this QR private. Scan with your wallet and check the session, awards and fee.';
              image.scrollIntoView({ block: 'nearest' });
              break;
            case 'close': clearQr(); break;
            case 'signed':
              if (signed || !/^[0-9a-f]{63}[13579bdf]$/u.test(row.hash)) throw new Error();
              signed = true;
              clearQr();
              onSigned(row.hash);
              message.textContent = 'Signed. Checking execution. Keep the transaction hash.';
              break;
            case 'verified': {
              if (!signed) throw new Error();
              if (row.award) {
                terms.textContent = 'Awards · ' + row.award.entrants.map((item: {slot: number; amount: string}) =>
                  `slot ${item.slot} · ${item.amount} XOR`).join(', ');
              }
              const payout = row.unpaid === null ? 'Payment status unknown.'
                : row.unpaid.length === 0 ? 'No outstanding awards at that block.'
                : 'Still in custody · ' + row.unpaid.map((item: {slot: number; remaining: string}) =>
                    `slot ${item.slot} · ${item.remaining} XOR`).join(', ');
              message.textContent = `Execution verified at block ${row.height}. ${payout}`;
              return;
            }
            default: throw new Error();
          }
        }
      }
    } catch {
      if (!signal.aborted) message.textContent = signed
        ? 'Execution unconfirmed. Verify the receipt with this hash. Do not submit again.'
        : 'Request stopped. Check deployment pins, fee, mirror and wallet. If signed, recover the hash from the local terminal before retrying.';
    } finally {
      cancel();
    }
  })();
}
