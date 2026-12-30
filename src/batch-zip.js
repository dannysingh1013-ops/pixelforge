import { zipSync } from 'fflate';

export async function archive(files) {
  const entries = Object.create(null);
  for (const [index, {name, blob}] of files.entries()) {
    // A numeric prefix also keeps duplicate filenames distinct on extraction.
    const safe = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_');
    entries[(index + 1) + '-' + safe] = new Uint8Array(await blob.arrayBuffer());
  }
  // Images are already compressed. Store them without another compression pass.
  return new Blob([zipSync(entries, { level: 0 })], {type: 'application/zip'});
}
