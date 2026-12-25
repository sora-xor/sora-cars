// Real browser gameplay key, interrupted-device restoration and wallet review
// against an intercepted public ledger fixture. No approval or network write.
import assert from 'node:assert/strict';

export async function checkRecovery(page, row, sessionId, pins, setHeight) {
  page.setDefaultTimeout(15_000);
  const field = id => page.locator('#entry-' + id);
  const read = async (operation) => {
    await field('read-recovery').click();
    await page.waitForFunction(() => !document.querySelector('#entry-fields').disabled);
    const text = await field('recovery-info').textContent();
    assert(text.includes(operation), text + ' ' + await field('status').textContent());
  };
  const review = async (operation, controls, backup, failure) => {
    if (await field('join').isVisible()) {
      await field('pass').fill('synthetic local driving');
      await field('confirm').fill('synthetic local driving');
    }
    if (backup) await field('restore').setInputFiles({ name:'game-key.json', mimeType:'application/json', buffer:Buffer.from(backup) });
    if (controls !== undefined) await field('controls').fill(controls);
    await field('prepare').click();
    await page.waitForFunction(() => !document.querySelector('#entry-fields').disabled || !document.querySelector('#entry-review').hidden);
    if (failure) {
      assert.match(await field('status').textContent(), failure);
      assert(await field('review').isHidden());
      return;
    }
    assert(await field('review').isVisible(), await field('status').textContent());
    assert((await field('terms').textContent()).includes(operation));
    assert(await field('qr').isHidden());
  };
  const back = () => field('edit').click();
  const operation = 'ChallengeGameSessionV1';
  const controls = '1,5,9,17,33,0';
  const originalAccounts = row.participants.map(({account}) => account);
  const checkOriginalSlots = async expected => {
    const reviewed = await field('terms').locator('dt').evaluateAll(labels => labels
      .filter(label => label.textContent.startsWith('Original slot '))
      // Long account IDs add a copy button to the label.
      .map(label => [label.firstChild.textContent, label.nextElementSibling.textContent]));
    assert.deepEqual(reviewed, expected.map((account, slot) => ['Original slot ' + slot, account]));
  };
  const backup = await page.evaluate(async ({pins,sessionId}) => {
    const {gameplayKey} = await import('/src/chain/native-gameplay.ts');
    return (await gameplayKey(pins.network,sessionId,'synthetic local driving')).encrypted;
  },{pins,sessionId});
  await page.locator('#drive-recovery').evaluate(details => { details.open = true; });
  await page.locator('#drive-recover').click();
  assert.equal(await field('op').inputValue(), 'recover');
  assert.equal(await field('session').inputValue(), sessionId);
  assert.equal(await field('stake').inputValue(), '1');
  await read(operation);
  await field('fee').fill('0.012500000000000001');
  await review(operation, undefined, undefined, /at most 0.0125/u);
  await field('fee').fill('0.01');
  await review(operation);
  await checkOriginalSlots(originalAccounts);
  await back();
  const phase = (name, deadline) => { row.revision++; row.phase.kind = name; row.deadline_height = deadline; };
  phase('selecting_checkpoint', 130);
  await read('Checkpoint selection');
  assert(await field('prepare').isHidden());
  setHeight(130);
  await read('AdvanceGameDeadlineV1');
  await review('AdvanceGameDeadlineV1');
  await back();
  phase('forced_commit', 146);
  await read('CommitGameInputsV1');
  await review('CommitGameInputsV1', controls);
  row.input_commitments[0] = await field('terms').locator('dt').filter({hasText:'Salted commitment'})
    .evaluate(label => label.nextElementSibling.textContent);
  await back();
  phase('forced_reveal', 162);
  setHeight(147);
  await read('RevealGameInputsV1');
  await review('RevealGameInputsV1', '');
  assert((await field('terms').textContent()).includes('Controls1, 5, 9, 17, 33, 0'));
  await back();
  // Restore on an empty device. The cached controls and terminal lock are gone.
  await page.evaluate(() => localStorage.clear());
  await read('RevealGameInputsV1');
  await review('RevealGameInputsV1', '1,1,1,1,1,1', backup, /differ from the retained commitment/u);
  await review('RevealGameInputsV1', controls, backup);
  await back();
  row.input_reveals[0] = controls.split(',').flatMap(v => [Number(v), 0]);
  row.revision++;
  setHeight(162);
  await read('AdvanceGameDeadlineV1');
  await review('AdvanceGameDeadlineV1');
  assert((await field('terms').textContent()).includes('Missing slots1'));
  await back();
  phase('awaiting_proof', 178);
  row.participants[1].dnf_at_tick = 0;
  row.next_tick = 6;
  row.epoch = 1;
  row.forced_batches = [{epoch:0,start_tick:0,inputs:[row.input_reveals[0],[]],dnf_slots:[1]}];
  row.input_reveals.fill(null);
  row.input_commitments.fill(null);
  await read('sealed');
  assert(await field('prepare').isHidden());
  await field('recovery-settle').click();
  assert.equal(await page.locator('#stock-session').inputValue(), sessionId);
  assert.equal(await page.locator('#stock-operation').inputValue(), 'settle');
  // An independent unstartable lobby fixture needs a fee payer only. No prior
  // gameplay key, password, or terminal claim can make it eligible early.
  phase('lobby', 163);
  row.participants.pop();
  Object.assign(row, {revision:2, epoch:0, next_tick:0, checkpoint:null,
    input_commitments:[],input_reveals:[],forced_batches:[]});
  await page.evaluate(async ({pins, sessionId}) => {
    const modal = document.querySelector('dialog');
    const {nativeEntryDialog} = await import('/src/ui/native-entry.ts');
    nativeEntryDialog(html => {modal.innerHTML=html;modal.showModal();}, modal, pins,
      {track:0,capacity:2,car:1,mode:'recover',sessionId,stake:'1'});
  }, {pins, sessionId});
  await read('Wait for the join deadline');
  assert(await field('prepare').isHidden());
  setHeight(163);
  await read('ExpireGameSessionV1');
  assert(await field('join').isHidden());
  await field('fee').fill('0.01');
  await review('ExpireGameSessionV1');
  await checkOriginalSlots(originalAccounts.slice(0, 1));
  await back();
  phase('cancelled', 163);
  row.terminal_at_height = 164;
  row.payout_claims = [{slot:0,amount:'1',remaining:'1'}];
  setHeight(164);
  await read('claim any outstanding award');
  await field('recovery-settle').click();
  assert.equal(await page.locator('#stock-session').inputValue(), sessionId);
  assert.equal(await page.locator('#stock-operation').inputValue(), 'claim');
  assert.equal(await page.locator('#stock-slot').inputValue(), '0');
  assert(await page.locator('#stock-slot-field').isVisible());
  console.log('Recovered a signed challenge, forced controls, encrypted opening, restored backup, DNF review, settlement handoff and expired-lobby refund review.');
}
