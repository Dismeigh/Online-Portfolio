import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const reader=vm.runInNewContext(readFileSync(new URL('../dist/dayweave/shifts.js',import.meta.url),'utf8')+'\nShiftReader');
const rows=text=>Array.from(reader.parse(text,'2026-12-18').days,d=>[d.date,d.start,d.end,d.status]);
test('DayWeaver screenshot reader keeps dated shifts, explicit days off, and overnight hours',()=>{
 assert.deepEqual(rows('December 2026\nFri 18 3:00 AM – 11:00 AM\nSat 19 Off\nSun 20 9:00p - 5:00a'),[
 ['2026-12-18','03:00','11:00','scheduled'],['2026-12-19','','','off'],['2026-12-20','21:00','05:00','scheduled']]);
 assert.deepEqual(rows('20 - 26 Dec 2026\nSun\n0300 - 1100\nMonday No shift scheduled'),[
 ['2026-12-20','03:00','11:00','scheduled'],['2026-12-21','','','off']]);
});
test('DayWeaver skips unclear rows and duplicate times without inventing days off',()=>{
 assert.deepEqual(rows('12/18 3 - 11\n12/19\n12/20 9 - 5 PM'),[]);
 assert.deepEqual(rows('12/18/2026 03:00 - 11:00\n12/18/2026 03:00 - 11:00\n12/18/2026 14:00 - 17:00'),[
 ['2026-12-18','03:00','11:00','scheduled'],['2026-12-18','14:00','17:00','scheduled']]);
 assert.deepEqual(rows('01/02 12:00 AM - 12:00 PM'),[['2027-01-02','00:00','12:00','scheduled']]);
});
test('Mobile schedule toolbar noise and a notes card are not shifts',()=>{
 const lines=['= December v :','My schedule Full schedule Available','20 No shift scheduled.','SUN','21 8:00 AM - 4:00 PM - 7h','MON','22 8:00 AM - 4:00 PM - 7h','TUE','23 12:00 PM - 8:00 PM + 7h','WED','24 8:00 AM - 1:00 PM + 5h','THU',"FRI Today’s notes",'26 No shift scheduled.','SAT'];
 assert.deepEqual(rows(lines.join('\n')),[
 ['2026-12-20','','','off'],['2026-12-21','08:00','16:00','scheduled'],['2026-12-22','08:00','16:00','scheduled'],
 ['2026-12-23','12:00','20:00','scheduled'],['2026-12-24','08:00','13:00','scheduled'],['2026-12-26','','','off']]);
});
