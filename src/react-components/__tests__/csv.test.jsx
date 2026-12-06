import { csvCell, csvFileName, responsesToCsv, downloadCsv } from '@utils/csv.js';

describe('CSV Utilities', () => {
  test('csvCell handles formula injection protection and commas/quotes escaping', () => {
    expect(csvCell('normal')).toBe('normal');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('Hello, World')).toBe('"Hello, World"');
    expect(csvCell('He said "Hi"')).toBe('"He said ""Hi"""');
  });

  test('csvFileName creates clean lowercase hyphens slug', () => {
    expect(csvFileName('Week 1 Study Groups!')).toBe('week-1-study-groups-responses.csv');
    expect(csvFileName('')).toBe('survey-responses.csv');
  });

  test('responsesToCsv generates correct headers and formatted row values', () => {
    const responses = [
      {
        uid: 'u1',
        name: 'Jane Doe',
        email: 'jane@example.com',
        updatedAt: { toDate: () => new Date('2026-11-01T12:00:00.000Z') },
        answers: { q1: ['Math', 'Science'], q2: ['Mon-09'] },
      },
    ];
    const questions = [
      { id: 'q1', type: 'interests', label: 'Topics' },
      { id: 'q2', type: 'availability', label: 'Free Time' },
    ];

    const csvOutput = responsesToCsv(responses, questions);
    expect(csvOutput).toContain('student_uid,name,email,updated_at,Topics,Free Time');
    expect(csvOutput).toContain('Jane Doe');
    expect(csvOutput).toContain('Math;Science');
    expect(csvOutput).toContain('Mon-09');
  });

  test('responsesToCsv shows block list uids as names joined with ";" and falls back to the uid', () => {
    const responses = [
      { uid: 'u1', name: 'Jane', email: 'j@x.com', answers: { b: ['u2', 'u3', 'u9'] } },
    ];
    const questions = [{ id: 'b', type: 'blocklist', label: 'Avoid' }];
    const csv = responsesToCsv(responses, questions, { u2: 'Bob Smith', u3: 'Cara Lee' });
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('student_uid,name,email,updated_at,Avoid');
    expect(lines[1]).toBe('u1,Jane,j@x.com,,Bob Smith;Cara Lee;u9');
  });

  test('responsesToCsv formats availability with if-needed slots, missing answers, and labels falling back to ids', () => {
    const responses = [
      {
        uid: 'u1', name: 'A', email: 'a@x.com',
        answers: { av: { available: ['Mon-09'], ifNeeded: ['Tue-10'] }, txt: 'hello', bl: 'not-an-array' },
      },
      { uid: 'u2', name: 'B', email: 'b@x.com' },
    ];
    const questions = [
      { id: 'av', type: 'availability' },
      { id: 'txt', type: 'text', label: 'Notes' },
      { id: 'bl', type: 'blocklist', label: 'Block' },
    ];
    const lines = responsesToCsv(responses, questions).split('\r\n');
    expect(lines[0]).toBe('student_uid,name,email,updated_at,av,Notes,Block');
    expect(lines[1]).toBe('u1,A,a@x.com,,Mon-09;Tue-10 (if needed),hello,');
    expect(lines[2]).toBe('u2,B,b@x.com,,,,');
  });

  describe('downloadCsv', () => {
    const originalCreate = URL.createObjectURL;
    const originalRevoke = URL.revokeObjectURL;
    let clickSpy;

    afterEach(() => {
      URL.createObjectURL = originalCreate;
      URL.revokeObjectURL = originalRevoke;
      clickSpy?.mockRestore();
    });

    test('creates a BOM-prefixed Blob, clicks a temporary link with the filename, removes it, and revokes the URL', async () => {
      let createdBlob;
      URL.createObjectURL = jest.fn((blob) => {
        createdBlob = blob;
        return 'blob:fake-url';
      });
      URL.revokeObjectURL = jest.fn();
      const clicked = [];
      clickSpy = jest.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function () {
        clicked.push({
          href: this.getAttribute('href'),
          download: this.download,
          attached: document.body.contains(this),
        });
      });

      downloadCsv('my-file.csv', 'a,b\r\n');

      expect(URL.createObjectURL).toHaveBeenCalledTimes(1);
      expect(createdBlob).toBeInstanceOf(Blob);
      expect(createdBlob.type).toBe('text/csv;charset=utf-8');
      const buffer = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsArrayBuffer(createdBlob);
      });
      const bytes = Array.from(new Uint8Array(buffer));
      // UTF-8 BOM is EF BB BF, followed by the CSV bytes
      expect(bytes).toEqual([0xef, 0xbb, 0xbf, ...Array.from('a,b\r\n', (c) => c.charCodeAt(0))]);

      expect(clicked).toEqual([{ href: 'blob:fake-url', download: 'my-file.csv', attached: true }]);
      expect(document.querySelector('a[download]')).toBeNull();
      expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:fake-url');
    });
  });
});
