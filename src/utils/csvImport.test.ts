import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildCsvImportPreview,
  buildCsvTemplate,
  detectDelimiter,
  guessCsvColumnMapping,
  parseCsvText,
  parseFlexibleAmount,
  parseFlexibleDate,
} from './csvImport';

describe('csvImport', () => {
  it('detects comma, semicolon, and tab delimiters accurately', () => {
    assert.equal(detectDelimiter('Tanggal,Keterangan,Nominal\n2026-03-01,Gaji,1000000'), ',');
    assert.equal(detectDelimiter('Tanggal;Keterangan;Nominal\n01/03/2026;Belanja;50.000'), ';');
    assert.equal(detectDelimiter('Tanggal\tKeterangan\tNominal\n01/03/2026\tKopi\t35000'), '\t');
  });

  it('parses quoted fields with commas and escaped quotes', () => {
    const table = parseCsvText(
      'Tanggal,Keterangan,Nominal\n2026-03-01,"Belanja ""Bulanan"", Pasar",250000'
    );
    assert.equal(table.headers.length, 3);
    assert.equal(table.rows.length, 1);
    assert.equal(table.rows[0][1], 'Belanja "Bulanan", Pasar');
    assert.equal(table.rows[0][2], '250000');
  });

  it('guesses Indonesian bank & spreadsheet headers automatically', () => {
    const mapping = guessCsvColumnMapping([
      'Tgl Transaksi',
      'Uraian',
      'Debit',
      'Kredit',
      'Kategori',
      'Catatan',
    ]);
    assert.equal(mapping.date, 0);
    assert.equal(mapping.title, 1);
    assert.equal(mapping.debit, 2);
    assert.equal(mapping.credit, 3);
    assert.equal(mapping.category, 4);
    assert.equal(mapping.notes, 5);
  });

  it('parses flexible Indonesian and ISO dates', () => {
    assert.equal(parseFlexibleDate('2026-03-14'), '2026-03-14');
    assert.equal(parseFlexibleDate('2026-03-14 09:40:12'), '2026-03-14');
    assert.equal(parseFlexibleDate('14/03/2026'), '2026-03-14');
    assert.equal(parseFlexibleDate('05-11-26'), '2026-11-05');
    assert.equal(parseFlexibleDate('14 Mar 2026'), '2026-03-14');
    assert.equal(parseFlexibleDate('31/02/2026'), null);
    assert.equal(parseFlexibleDate('bukan tanggal'), null);
  });

  it('parses Indonesian Rupiah, decimals, negative values, and DB/CR markers', () => {
    assert.deepEqual(parseFlexibleAmount('Rp 1.250.000,00'), {
      amount: 1250000,
      isNegative: false,
      hintType: undefined,
    });
    assert.deepEqual(parseFlexibleAmount('1,250,000.50'), {
      amount: 1250001,
      isNegative: false,
      hintType: undefined,
    });
    assert.deepEqual(parseFlexibleAmount('(150.000)'), {
      amount: 150000,
      isNegative: true,
      hintType: 'expense',
    });
    assert.deepEqual(parseFlexibleAmount('500000 DB'), {
      amount: 500000,
      isNegative: false,
      hintType: 'expense',
    });
    assert.deepEqual(parseFlexibleAmount('3000000 CR'), {
      amount: 3000000,
      isNegative: false,
      hintType: 'income',
    });
    assert.equal(parseFlexibleAmount('0'), null);
  });

  it('supports debit/credit split columns and flags existing & intra-batch duplicates', () => {
    const csv = [
      'Tanggal;Keterangan;Debit;Kredit',
      '01/03/2026;Gaji Bulanan;;10.000.000',
      '02/03/2026;Listrik PLN;450.000;',
      '02/03/2026;Listrik PLN Ulang;450.000;',
      '03/03/2026;Makan Siang;75.000;',
      '03/03/2026;Makan Siang Dobel;75.000;',
      '99/99/2026;Tanggal Salah;50.000;',
      '04/03/2026;X;50.000;',
    ].join('\n');

    const table = parseCsvText(csv);
    const mapping = guessCsvColumnMapping(table.headers);
    const existing = [
      { date: '2026-03-02', amount: 450000, type: 'expense' as const },
    ];

    const preview = buildCsvImportPreview(table.rows, mapping, existing);
    assert.equal(preview.validCount, 2); // Gaji + Makan Siang #1
    assert.equal(preview.duplicateCount, 3); // Listrik #1 + Listrik #2 (both match existing) + Makan Siang #2 (intra-batch)
    assert.equal(preview.invalidCount, 2); // bad date + 1-char title

    assert.equal(preview.rows[0].type, 'income');
    assert.equal(preview.rows[0].status, 'valid');
    assert.equal(preview.rows[1].status, 'duplicate');
    assert.equal(preview.rows[1].reason, 'Sudah ada di Buku Kas');
    assert.equal(preview.rows[4].status, 'duplicate');
    assert.equal(preview.rows[4].reason, 'Kembar di file impor');
    assert.equal(preview.rows[5].status, 'invalid');
    assert.equal(preview.rows[6].status, 'invalid');
  });

  it('produces a valid downloadable sample CSV template', () => {
    const template = buildCsvTemplate();
    const table = parseCsvText(template);
    const mapping = guessCsvColumnMapping(table.headers);
    const preview = buildCsvImportPreview(table.rows, mapping, []);
    assert.equal(preview.validCount, 4);
    assert.equal(preview.invalidCount, 0);
    assert.equal(preview.duplicateCount, 0);
  });
});
