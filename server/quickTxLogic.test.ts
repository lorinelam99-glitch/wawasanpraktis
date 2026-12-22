import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseQuickTxOutput,
  validateQuickTxRequest,
} from './quickTxLogic';

test('validateQuickTxRequest rejects empty payload and invalid image mime types', () => {
  assert.equal(validateQuickTxRequest({}).ok, false);
  assert.equal(validateQuickTxRequest({ text: 'a' }).ok, false);
  assert.equal(
    validateQuickTxRequest({
      imageBase64: 'AAAA',
      imageMimeType: 'image/svg+xml',
    }).ok,
    false
  );
});

test('validateQuickTxRequest strips data URL prefix and validates base64 image', () => {
  const res = validateQuickTxRequest({
    imageBase64: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
    currency: 'IDR',
    todayIso: '2026-12-21',
    wallets: ['BCA Utama', 'GoPay'],
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.imageMimeType, 'image/jpeg');
    assert.equal(res.data.imageBase64, '/9j/4AAQSkZJRg==');
    assert.deepEqual(res.data.wallets, ['BCA Utama', 'GoPay']);
  }
});

test('parseQuickTxOutput maps categories strictly and converts USD to integer IDR', () => {
  const raw = JSON.stringify({
    summary: 'Terdeteksi 2 transaksi dari kalimat Anda.',
    transactions: [
      {
        type: 'expense',
        category: 'Keinginan',
        title: 'Kopi susu kafe',
        amount: 5.5,
        currency: 'USD',
        date: '2026-12-20',
        walletHint: 'GoPay',
        notes: 'Ngopi sore',
      },
      {
        type: 'income',
        category: 'Freelance desain',
        title: 'Proyek desain logo',
        amount: 1500000,
        currency: 'IDR',
        date: 'invalid-date',
        walletHint: 'BCA',
        notes: '',
      },
    ],
  });

  const parsed = parseQuickTxOutput(raw, '2026-12-21', 'IDR', 16000);
  assert.ok(parsed);
  assert.equal(parsed.transactions.length, 2);
  assert.equal(parsed.transactions[0].amountIdr, 88000);
  assert.equal(parsed.transactions[0].category, 'Keinginan');
  assert.equal(parsed.transactions[0].date, '2026-12-20');
  assert.equal(parsed.transactions[1].type, 'income');
  assert.equal(parsed.transactions[1].category, 'Usaha & Sampingan');
  assert.equal(parsed.transactions[1].date, '2026-12-21');
});

test('parseQuickTxOutput returns null when no valid positive transactions exist', () => {
  const raw = JSON.stringify({
    summary: 'Kosong',
    transactions: [{ type: 'expense', category: 'Kebutuhan', title: 'X', amount: 0 }],
  });
  assert.equal(parseQuickTxOutput(raw, '2026-12-21', 'IDR', 16200), null);
});
