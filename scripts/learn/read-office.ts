/** Reads a PowerPoint or a Word file into evidence, from its own XML. No program is started and no link is followed. */
import fs from 'node:fs';
import path from 'node:path';
import { cleanName, emptyEvidence, type Evidence } from './evidence.ts';
import { readDocx } from './lib/docx.ts';
import { readPptx } from './lib/pptx.ts';
import { ZipRefusal } from './lib/zip.ts';

const LARGEST = 100 * 1024 * 1024;

export function readOffice(file: string): Evidence {
  const kind = /\.(docx|dotx)$/i.test(file) ? 'docx' : 'pptx', e = emptyEvidence(kind, path.basename(file));
  try {
    if (fs.statSync(file).size > LARGEST) throw new ZipRefusal('the file is larger than 100 MB');
    (kind === 'docx' ? readDocx : readPptx)(e, fs.readFileSync(file));
    return e;
  } catch (error) {
    // Half a reading is not evidence: what was gathered before the fault is dropped with it.
    const none = emptyEvidence(kind, path.basename(file));
    none.notes.push(`Nothing was read from the ${kind === 'docx' ? 'Word' : 'PowerPoint'} file: ${error instanceof ZipRefusal ? error.message.replace(/"[^"]*"/g, 'inside it').replace(/<[^>]*>/g, '') : (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'it is not there' : `it could not be understood (${cleanName((error as Error).message)})`}.`);
    return none;
  }
}
