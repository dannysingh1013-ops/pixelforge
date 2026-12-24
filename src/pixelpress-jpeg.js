import encode, { init } from '@jsquash/jpeg/encode.js';

self.onmessage = async ({data}) => {
  try {
    const response = await fetch('/media/mozjpeg_enc.wasm');
    await init(await WebAssembly.compile(await response.arrayBuffer()));
    const output = await encode({data: new Uint8ClampedArray(data.pixels), width: data.width, height: data.height}, {
      progressive: data.progressive, quality: data.quality
    });
    self.postMessage({output}, [output]);
  } catch (error) { self.postMessage({error: error.message}); }
};
