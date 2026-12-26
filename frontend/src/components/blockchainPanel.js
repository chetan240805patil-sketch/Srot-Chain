import { CHAIN, addrUrl, txUrl } from '../config/chain.js';
import { esc, fmtTime, shortHash } from '../utils/format.js';
import { getLocale } from '../i18n/index.js';

export function blockchainPanel(batch, status = 'verified') {
  const tx = batch.tx || { hash: null, block: null, at: null };
  const verified = status !== 'pending';
  const chainLabel = CHAIN.simulated ? 'Simulated' : 'Live · Polygon Amoy';
  const hashLink = tx.hash
    ? `<a href="${txUrl(tx.hash)}" target="_blank" rel="noopener noreferrer">${esc(shortHash(tx.hash))}</a> <button class="copy" data-action="copy" data-val="${esc(tx.hash)}" title="Copy transaction hash">Copy</button>`
    : 'pending';
  const contractLink = `<a href="${addrUrl(CHAIN.contract)}" target="_blank" rel="noopener noreferrer">${esc(CHAIN.contract)}</a>`;

  return `<div class="bc-panel">
    <div class="bc-head">
      <div class="t">${verified ? 'Verified On-Chain' : 'Awaiting on-chain confirmation'}
        <small>${esc(CHAIN.network)} · <span class="chain-mode">${chainLabel}</span></small></div>
      <span class="chain-tag ${CHAIN.simulated ? 'simulated' : 'live'}">${chainLabel}</span>
    </div>
    <div class="bc-body">
      <div class="bc-row"><div class="k">Network</div><div class="v">${esc(CHAIN.network)} · ${CHAIN.chainId}</div></div>
      <div class="bc-row"><div class="k">Block</div><div class="v mono">#${tx.block ? Number(tx.block).toLocaleString(getLocale()) : '—'}</div></div>
      <div class="bc-row"><div class="k">Transaction</div><div class="v mono">${hashLink}</div></div>
      <div class="bc-row"><div class="k">Timestamp</div><div class="v">${fmtTime(tx.at)}</div></div>
      <div class="bc-row wide"><div class="k">Contract Address</div><div class="v mono mono-dim">${contractLink}</div></div>
    </div>
  </div>`;
}
