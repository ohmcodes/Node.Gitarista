// Test stand-in for Audiveris: writes a tiny .mxl into the --output dir.
import fs from 'node:fs'; import path from 'node:path'; import AdmZip from 'adm-zip';
const out = process.argv[process.argv.indexOf('-output') + 1];
const xml = '<?xml version="1.0"?><score-partwise><part-list/><part id="P1"><measure number="1"><attributes><divisions>1</divisions></attributes><note><pitch><step>C</step><octave>4</octave></pitch><duration>1</duration></note></measure></part></score-partwise>';
const z = new AdmZip(); z.addFile('META-INF/container.xml', Buffer.from('<container><rootfiles><rootfile full-path="score.xml"/></rootfiles></container>')); z.addFile('score.xml', Buffer.from(xml));
z.writeZip(path.join(out, 'in.mxl'));
