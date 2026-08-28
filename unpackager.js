/*!
 * This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/.
 */

var unpackage = (function(JSZip) {
  'use strict';

  if (!JSZip) {
    if (typeof require === 'function') {
      JSZip = require('@turbowarp/jszip');
    } else {
      throw new Error('JSZip not loaded via script tag and not in Node.js');
    }
  }

  /**
   * @returns {Promise<JSZip>}
   */
  const unzipOrNull = async (binaryData) => {
    try {
      return await JSZip.loadAsync(binaryData, {
        recoverCorrupted: true,
      });
    } catch (e) {
      return null;
    }
  };

  /**
   * @param {Blob|Buffer|Uint8Array} data
   * @returns {Promise<string>}
   */
  const readAsText = (data) => {
    if (typeof Blob !== 'undefined' && data instanceof Blob) {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error('Could not read as text'));
        reader.readAsText(data);
      });
    }
    if (typeof Buffer !== 'undefined' && Buffer.isBuffer(data)) {
      return Promise.resolve(data.toString('utf-8'));
    }
    if (data instanceof Uint8Array) {
      return Promise.resolve(new TextDecoder().decode(data));
    }
    throw new Error('Could not read as text');
  };

  /**
   * @param {string} string
   * @param {RegExp} regex
   * @returns {string[][]}
   */
  const matchAll = (string, regex) => {
    const result = [];
    let match = null;
    while ((match = regex.exec(string)) !== null) {
      result.push(match);
    }
    return result;
  };

  const getContainingFolder = (name) => {
    const parts = name.split('/');
    parts.pop();
    return parts.join('/');
  };

  const identifyProjectJSONType = (data) => {
    if ('targets' in data) {
      return 'sb3';
    } else if ('objName' in data) {
      return 'sb2';
    }
    throw new Error('Can not determine project.json type');
  };

  const decodeBase85WithLengthHeader = (str) => {
    const decode_1 = (str) => {
      // The initial version of base85
      // https://github.com/TurboWarp/packager/blob/9234d057585132d2514a831476abbcf2a7b9b151/src/packager/lib/base85-encode.js
      // "0x29 - 0x7d of ASCII with 0x5c (\) replaced with 0x7e (~)"
      const getValue = (code) => {
        if (code === 0x7e) {
          return 0x5c - 0x29;
        }
        return code - 0x29;
      };
      const toMultipleOfFour = (n) => {
        if (n % 4 === 0) {
          return n;
        }
        return n + (4 - n % 4);
      };
      const stringToBytes = (str) => new TextEncoder().encode(str);
      const lengthEndsAt = str.indexOf(',');
      const byteLength = +str.substring(0, lengthEndsAt);
      const resultBuffer = new ArrayBuffer(toMultipleOfFour(byteLength));
      const resultView = new DataView(resultBuffer);
      const stringBytes = stringToBytes(str);
      for (let i = lengthEndsAt + 1, j = 0; i < str.length; i += 5, j += 4) {
        resultView.setUint32(j, (
          getValue(stringBytes[i + 4]) * 85 * 85 * 85 * 85 +
          getValue(stringBytes[i + 3]) * 85 * 85 * 85 +
          getValue(stringBytes[i + 2]) * 85 * 85 +
          getValue(stringBytes[i + 1]) * 85 +
          getValue(stringBytes[i])
        ), true);
      }
      return new Uint8Array(resultBuffer, 0, byteLength);
    };

    const decode_2 = (str) => {
      // Second version, modified to be HTML safe
      // https://github.com/TurboWarp/packager/blob/44638a3f6daf03290c4020c5fd0d022edc1d0229/src/packager/lib/base85-encode.js
      // "The character set used is 0x2a - 0x7e of ASCII"
      // "0x3c (<) is replaced with 0x28 (opening parenthesis) and 0x3e (>) is replaced with 0x29 (closing parenthesis)"
      const getValue = (code) => {
        if (code === 0x28) code = 0x3c;
        if (code === 0x29) code = 0x3e;
        return code - 0x2a;
      };
      const toMultipleOfFour = (n) => {
        if (n % 4 === 0) {
          return n;
        }
        return n + (4 - n % 4);
      };
      const stringToBytes = (str) => new TextEncoder().encode(str);
      const lengthEndsAt = str.indexOf(',');
      const byteLength = +str.substring(0, lengthEndsAt);
      const resultBuffer = new ArrayBuffer(toMultipleOfFour(byteLength));
      const resultView = new DataView(resultBuffer);
      const stringBytes = stringToBytes(str);
      for (let i = lengthEndsAt + 1, j = 0; i < str.length; i += 5, j += 4) {
        resultView.setUint32(j, (
          getValue(stringBytes[i + 4]) * 85 * 85 * 85 * 85 +
          getValue(stringBytes[i + 3]) * 85 * 85 * 85 +
          getValue(stringBytes[i + 2]) * 85 * 85 +
          getValue(stringBytes[i + 1]) * 85 +
          getValue(stringBytes[i])
        ), true);
      }
      return new Uint8Array(resultBuffer, 0, byteLength);
    };

    const decode_3 = (str) => {
      // Third version, length header was is now encoded so people don't misinterpret it
      // https://github.com/TurboWarp/packager/blob/61b6905853320332dd44b08f9f7ab03c4b3542b9/src/packager/base85.js
      const getValue = (code) => {
        if (code === 0x28) code = 0x3c;
        if (code === 0x29) code = 0x3e;
        return code - 0x2a;
      };
      const toMultipleOfFour = (n) => {
        if (n % 4 === 0) {
          return n;
        }
        return n + (4 - n % 4);
      };
      const lengthEndsAt = str.indexOf(',');
      const byteLength = +str
        .substring(0, lengthEndsAt)
        .split('')
        .map(i => String.fromCharCode(i.charCodeAt(0) - 49))
        .join('');
      const resultBuffer = new ArrayBuffer(toMultipleOfFour(byteLength));
      const resultView = new DataView(resultBuffer);
      for (let i = lengthEndsAt + 1, j = 0; i < str.length; i += 5, j += 4) {
        resultView.setUint32(j, (
          getValue(str.charCodeAt(i + 4)) * 85 * 85 * 85 * 85 +
          getValue(str.charCodeAt(i + 3)) * 85 * 85 * 85 +
          getValue(str.charCodeAt(i + 2)) * 85 * 85 +
          getValue(str.charCodeAt(i + 1)) * 85 +
          getValue(str.charCodeAt(i))
        ), true);
      }
      return new Uint8Array(resultBuffer, 0, byteLength);
    };

    const header = str.substring(0, str.indexOf(','));
    // Version 1 and 2 use numbers for the length header while version 3 encodes it
    if (/^\d+$/.test(header)) {
      // Version 2 uses \, version 1 does not
      // This is accurate enough for now. Technically someone could encode something with
      // version 2 that doesn't include \, but projects are effectively random bytes to
      // zip compression so the likelihood of that happening randomly is pretty low.
      if (str.includes('\\')) {
        return decode_2(str);
      }
      return decode_1(str);
    }
    return decode_3(str);
  };

  const decodeBase85WithoutLengthHeader = (str, length) => {
    // Base 85, version 4: Length header is gone

    const getBase85DecodeValue = (code) => {
      if (code === 0x28) code = 0x3c;
      if (code === 0x29) code = 0x3e;
      return code - 0x2a;
    };

    const buffer = new ArrayBuffer(Math.ceil(length / 4) * 4);
    const view = new DataView(buffer, 0, Math.floor(str.length / 5 * 4));
    for (let i = 0, j = 0; i < str.length; i += 5, j += 4) {
      view.setUint32(j, (
        getBase85DecodeValue(str.charCodeAt(i + 4)) * 85 * 85 * 85 * 85 +
        getBase85DecodeValue(str.charCodeAt(i + 3)) * 85 * 85 * 85 +
        getBase85DecodeValue(str.charCodeAt(i + 2)) * 85 * 85 +
        getBase85DecodeValue(str.charCodeAt(i + 1)) * 85 +
        getBase85DecodeValue(str.charCodeAt(i))
      ), true);
    }
    return new Uint8Array(buffer, 0, length);
  };

  /**
   * @param {string} str
   * @returns {Uint8Array}
   */
  const decodeBase64 = (str) => {
    const decoded = atob(str);
    const result = new Uint8Array(decoded.length);
    for (let i = 0; i < decoded.length; i++) {
      result[i] = decoded.charCodeAt(i);
    }
    return result;
  };

  /**
   * @param {string} uri
   */
  const decodeDataURI = (uri) => {
    const parts = uri.split(';base64,');
    if (parts.length < 2) {
      throw new Error('Data URI is not base64');
    }
    const base64 = parts[1];
    return decodeBase64(base64);
  };

  /**
   * Find a file in a JSZip using its name regardless of the folder it's in.
   * @param {JSZip} zip
   * @param {string} path
   * @returns {JSZip.File|null}
   */
  const findFileInZip = (zip, path) => {
    const f = zip.file(path);
    if (f) {
      return f;
    }
    for (const filename of Object.keys(zip.files)) {
      if (filename.endsWith(`/${path}`)) {
        return zip.file(filename);
      }
    }
    return null;
  };

  // SKY password encryption ("password encryption" feature).
  // This must stay in sync with packager/src/packager/sky-crypto.js:
  //   magic "SKYENC1" + version (u8) + saltLen (u32le) + iterations (u32le)
  //   + nonceLen (u32le) + cipherLen (u32le) + salt + nonce + AES-GCM ciphertext
  // key = PBKDF2-SHA-256(password, salt, iterations) -> AES-256-GCM
  // The password / derived key are never stored in the container.
  const SKY_MAGIC_STR = 'SKYENC1';
  const SKY_VERSION = 1;
  const SKY_ITERATIONS = 210000;
  const SKY_TEXT_ENCODER = new TextEncoder();

  const skyIsEncrypted = (data) => {
    const view = new Uint8Array(data);
    if (view.length < 24) {
      return false;
    }
    for (let i = 0; i < SKY_MAGIC_STR.length; i++) {
      if (view[i] !== SKY_MAGIC_STR.charCodeAt(i)) {
        return false;
      }
    }
    return true;
  };

  const skyDeriveKey = async (password, salt, iterations) => {
    const importKey = async () => {
      if (globalThis.crypto && globalThis.crypto.subtle) {
        return globalThis.crypto.subtle.importKey(
          'raw',
          SKY_TEXT_ENCODER.encode(password),
          'PBKDF2',
          false,
          ['deriveKey']
        );
      }
      throw new Error('Web Crypto is not available.');
    };
    const passwordKey = await importKey();
    return globalThis.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt,
        iterations,
        hash: 'SHA-256'
      },
      passwordKey,
      {
        name: 'AES-GCM',
        length: 256
      },
      false,
      ['decrypt']
    );
  };

  const decryptProject = async (containerData, password) => {
    const u = new Uint8Array(containerData);
    const view = new DataView(u.buffer, u.byteOffset, u.byteLength);
    const version = view.getUint8(7);
    if (version !== SKY_VERSION) {
      throw new Error(`Unsupported SKY container version: ${version}`);
    }
    const saltLen = view.getUint32(8, true);
    const iterations = view.getUint32(12, true);
    const nonceLen = view.getUint32(16, true);
    const cipherLen = view.getUint32(20, true);
    let offset = 24;
    if (offset + saltLen + nonceLen + cipherLen > u.length) {
      throw new Error('Corrupted SKY container: length mismatch.');
    }
    const salt = u.subarray(offset, offset + saltLen);
    offset += saltLen;
    const nonce = u.subarray(offset, offset + nonceLen);
    offset += nonceLen;
    const ciphertext = u.subarray(offset, offset + cipherLen);

    const key = await skyDeriveKey(password, salt, iterations);
    const plain = await globalThis.crypto.subtle.decrypt(
      {
        name: 'AES-GCM',
        iv: nonce,
        tagLength: 128
      },
      key,
      ciphertext
    );
    return new Uint8Array(plain);
  };

  // SKY permanent encryption ("permanent encryption" feature, SKYHARD1).
  // No password: the container is a self-unpacking obfuscation format and the
  // unpackager restores the original compressed project zip purely in memory.
  // This must stay in sync with packager/src/packager/sky-crypto.js:
  //   magic "SKYHARD1" + version (u8) + seed (u32le XOR mask)
  //   + originalLength (u32le) + transformed payload
  // The transform is a multi-round pipeline (block shuffle + noise padding,
  // then a custom substitution table); every parameter is derived from a
  // single 32-bit seed that is itself derived from the plain payload. No plain
  // algorithm parameter table is stored in the container.
  const SKY_HARD_MAGIC_STR = 'SKYHARD1';
  const SKY_HARD_VERSION = 1;
  const SKY_HARD_SEED_MASK = 0xa5c3f19e;

  const skyHardIsHard = (data) => {
    const u = new Uint8Array(data);
    if (u.length < 17) {
      return false;
    }
    for (let i = 0; i < SKY_HARD_MAGIC_STR.length; i++) {
      if (u[i] !== SKY_HARD_MAGIC_STR.charCodeAt(i)) {
        return false;
      }
    }
    return true;
  };

  const skyHardPRNG = (seed) => {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  };

  const skyHardRoundSeed = (seed, round) => {
    let s = (seed ^ 0x9e3779b9) >>> 0;
    s = Math.imul(s ^ (s >>> 16), 0x21f0aaad) >>> 0;
    s = Math.imul(s ^ (s >>> 15), 0x735a2d97) >>> 0;
    s = (s ^ Math.imul(round + 1, 0x1b873593)) >>> 0;
    s = (s ^ (s >>> 13)) >>> 0;
    return s >>> 0;
  };

  const skyHardMakeSBox = (seed) => {
    const sbox = new Uint8Array(256);
    for (let i = 0; i < 256; i++) {
      sbox[i] = i;
    }
    const prng = skyHardPRNG(seed ^ 0x6d2b79f5);
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(prng() * (i + 1));
      const t = sbox[i];
      sbox[i] = sbox[j];
      sbox[j] = t;
    }
    const inv = new Uint8Array(256);
    for (let k = 0; k < 256; k++) {
      inv[sbox[k]] = k;
    }
    return inv;
  };

  const skyHardUntransform = (reordered, rseed) => {
    const prng = skyHardPRNG(rseed);
    const blockSize = 64 + Math.floor(prng() * 192);
    const padLen = Math.floor(prng() * (blockSize * 2));
    Math.floor(prng() * 251) + 5; // consume passNoise draw to align PRNG state

    const total = reordered.length;
    const numBlocks = Math.ceil(total / blockSize);
    const perm = [];
    for (let i = 0; i < numBlocks; i++) {
      perm.push(i);
    }
    for (let n = numBlocks - 1; n > 0; n--) {
      const j = Math.floor(prng() * (n + 1));
      const t = perm[n];
      perm[n] = perm[j];
      perm[j] = t;
    }

    const blocks = new Array(numBlocks);
    let offset = 0;
    for (const idx of perm) {
      const start = idx * blockSize;
      const len = Math.min(blockSize, total - start);
      blocks[idx] = reordered.subarray(offset, offset + len);
      offset += len;
    }
    const restored = new Uint8Array(total);
    let o = 0;
    for (const b of blocks) {
      restored.set(b, o);
      o += b.length;
    }
    return restored.subarray(0, total - padLen);
  };

  const skyHardUnpack = (containerData) => {
    const u = new Uint8Array(containerData);
    const view = new DataView(u.buffer, u.byteOffset, u.byteLength);
    const version = view.getUint8(8);
    if (version !== SKY_HARD_VERSION) {
      throw new Error(`Unsupported SKY hard container version: ${version}`);
    }
    const seed = (view.getUint32(9, true) ^ SKY_HARD_SEED_MASK) >>> 0;
    const originalLength = view.getUint32(13, true);
    const payload = u.subarray(17);
    if (payload.length < originalLength) {
      throw new Error('Corrupted SKYHARD1 container: payload too short.');
    }

    const inv = skyHardMakeSBox(seed);
    for (let i = 0; i < payload.length; i++) {
      payload[i] = inv[payload[i]];
    }

    const rounds = 4 + (seed % 3);
    let data = payload;
    for (let r = rounds; r >= 1; r--) {
      data = skyHardUntransform(data, skyHardRoundSeed(seed, r));
    }
    if (data.length !== originalLength) {
      throw new Error('Corrupted SKYHARD1 container: length mismatch after un-pack.');
    }
    return data;
  };

  /**
   * If the given bytes are a SKYENC1 encrypted container, request a password
   * (via options.password or the options.getPassword provider) and decrypt it
   * in memory before anything else happens. The password is never written out.
   * If the bytes are a SKYHARD1 permanent-encryption container, un-pack it in
   * memory without any password.
   * @param {Uint8Array} data
   * @param {object} options
   * @returns {Promise<Uint8Array>}
   */
  const maybeDecrypt = async (data, options) => {
    if (skyHardIsHard(data)) {
      // SKYHARD1 permanent encryption: no password involved.
      try {
        return skyHardUnpack(data);
      } catch (e) {
        const err = new Error(`Permanent-encrypted project could not be un-packed: ${e.message}`);
        err.skyHardCorrupt = true;
        throw err;
      }
    }
    if (!skyIsEncrypted(data)) {
      return data;
    }
    let password = options && options.password;
    if (!password && options && typeof options.getPassword === 'function') {
      password = await options.getPassword();
    }
    if (!password) {
      const err = new Error('This project is encrypted and requires a password to be unpackaged.');
      err.skyPasswordRequired = true;
      throw err;
    }
    try {
      return await decryptProject(data, password);
    } catch (e) {
      const err = new Error('Incorrect password or corrupted data. The project could not be decrypted.');
      err.skyWrongPassword = true;
      throw err;
    }
  };

  const unpackageBinaryBlob = async (data, options) => {
    data = await maybeDecrypt(data, options);
    const projectZip = await unzipOrNull(data);

    if (projectZip) {
      // The project is a compressed sb2 or sb3 project.
      const projectJSON = findFileInZip(projectZip, 'project.json');
      const projectJSONData = JSON.parse(await projectJSON.async('text'));
      const type = identifyProjectJSONType(projectJSONData);
      return {
        type,
        data
      };
    }

    // The project is a Scratch 1 project.
    return {
      type: 'sb',
      data
    };
  };

  const zipToArrayBuffer = (zip) => {
    for (const file of Object.values(zip.files)) {
      file.date = new Date(1662869887000); // date of first unpackager commit :)
    }
    return zip.generateAsync({
      type: 'arraybuffer',
      compression: 'DEFLATE'
    });
  };

  const unpackage = async (data, options = {}) => {
    const packagedZip = await unzipOrNull(data);

    if (packagedZip) {
      // Raw sb2, raw sb3, and zip files generated by TurboWarp Packager have a project.json alongside the assets.
      const projectJSON = findFileInZip(packagedZip, 'project.json');
      if (projectJSON) {
        const innerFolderPath = getContainingFolder(projectJSON.name);
        const innerZip = packagedZip.folder(innerFolderPath);

        let sb3Assets = 0;
        let sb2Assets = 0;

        // Remove extra files that aren't part of the project but are in the same folder
        // This removes extra files from HTMLifier zips of Scratch 3 projects
        for (const path of Object.keys(innerZip.files)) {
          if (path === 'project.json') {
            // keep
          } else if (/^[a-f0-9]{32}\.[a-z0-9]{3}$/i.test(path)) {
            // sb3 asset; keep
            sb3Assets++;
          } else if (/^[0-9]+\.[a-z0-9]{3}$/i.test(path)) {
            // sb2 asset; keep
            sb2Assets++;
          } else {
            innerZip.remove(path);
          }
        }

        // Guess project time based on assets because we can't reliably parse the JSON without
        // importing @turbowarp/json. Only count as sb2 if we saw an sb2-style asset name and
        // and nothing that looks like an sb3. sb3 is much more common so if we're unsure,
        // we'll lean towards that if there's any ambiguity.
        const type = sb2Assets > 0 && sb3Assets === 0 ? 'sb2' : 'sb3';

        return {
          type,
          data: await zipToArrayBuffer(innerZip)
        };
      }

      const projectBinary = (
        // Zip files generated by the TurboWarp Packager, the legacy TurboWarp Packager, or the forkphorus packager
        // can have a "project.zip" file
        findFileInZip(packagedZip, 'project.zip') ||
        // Zip files generated by HTMLifier for Scratch 1 projects have a "project" file
        findFileInZip(packagedZip, 'project')
      );
      if (projectBinary) {
        const projectData = await projectBinary.async('arraybuffer');
        return unpackageBinaryBlob(projectData, options);
      }

      throw new Error('Input was a zip but we could not find a project.')
    }

    // SKY-specific containers: a raw SKYENC1 (password encryption) or
    // SKYHARD1 (permanent encryption) container can be dropped in directly.
    // Route it through the un-pack branch which restores the original
    // compressed project (with a password prompt for SKYENC1, no password for
    // SKYHARD1). Neither is a valid zip and neither matches any upstream
    // base85 / data-URI pattern, so this must happen before text parsing.
    if (skyHardIsHard(data) || skyIsEncrypted(data)) {
      return unpackageBinaryBlob(data, options);
    }

    const text = await readAsText(data);

    // SKY Editor password-encrypted HTML (redesigned mode): the playable
    // SKYPLAY1 container lives in the regular decodeChunk scripts (auto-plays,
    // no password), while the password-protected SKYENC1 "unpack container" is
    // embedded in dedicated sky-enc1 scripts with a distinct marker. Only the
    // SKYENC1 container can restore the original project and only with the
    // correct password, so it is extracted FIRST. Older SKY encrypted HTML
    // (no sky-enc1 marker) falls through to the decodeChunk branch below.
    let skyEnc1Matches = matchAll(text, /<script type="sky-enc1" data="([^"]+)">decodeSkyUnpack\((\d+)\)<\/script>/g);
    if (skyEnc1Matches.length) {
      const skyEnc1Base85 = skyEnc1Matches.map(i => i[1]).join('');
      const skyEnc1Length = skyEnc1Matches.map(i => +i[2]).reduce((a, b) => a + b, 0);
      return unpackageBinaryBlob(decodeBase85WithoutLengthHeader(skyEnc1Base85, skyEnc1Length), options);
    }

    // HTML files generated by some versions of the TurboWarp Packager use base85 in several inline script tags
    // that decode progressively (For simplicity we still just concatenate)
    // https://github.com/TurboWarp/packager/pull/861
    let base85Matches = matchAll(text, /<script data="([^"]+)">decodeChunk\((\d+)\)<\/script>/g);
    if (base85Matches.length) {
      const base85 = base85Matches.map(i => i[1]).join('');
      const length = base85Matches.map(i => +i[2]).reduce((a, b) => a + b, 0);
      return unpackageBinaryBlob(decodeBase85WithoutLengthHeader(base85, length), options);
    }

    // HTML files generated by some versions of the TurboWarp Packager use base85 in several inline script tags
    // that get concatenated at the end.
    base85Matches = matchAll(text, /<script type="p4-project">([^<]+)<\/script>/g);
    if (base85Matches.length) {
      const base85 = base85Matches.map(i => i[1]).join('');
      return unpackageBinaryBlob(decodeBase85WithLengthHeader(base85), options);
    }

    // HTML files generated by some versions of the TurboWarp Packager use base85 in one big script tag
    let base85Match = (
      // https://github.com/TurboWarp/packager/commit/45838ee9ced603058b774587b01808c2fae991ec
      text.match(/const result = base85decode\("(.+)"\);/) ||
      // https://github.com/TurboWarp/packager/commit/44638a3f6daf03290c4020c5fd0d022edc1d0229
      text.match(/<script id="p4-encoded-project-data" type="p4-encoded-project-data">([^<]+)<\/script>/)
    );
    if (base85Match) {
      const base85 = base85Match[1];
      return unpackageBinaryBlob(decodeBase85WithLengthHeader(base85), options);
    }

    const dataURIMatch = (
      // HTML files generated by old version of the TurboWarp Packager use inline base64
      // https://github.com/TurboWarp/packager/blob/33b7b8c43986485a97e6885a2bb004d6fcc20b08/src/packager/packager.js#L362-L368
      text.match(/const getProjectData = \(\) => fetch\("([a-zA-Z0-9+/=\-:;,]+)"\)/) ||
      // HTML files generated by the forkphorus packager use an inline base64 URL
      text.match(/var project = '([a-zA-Z0-9+/=\-:;,]+)';/) ||
      // HTML files generated by the legacy TurboWarp Packager use an inline base64 URL
      text.match(/window\.__PACKAGER__ = {\n    projectData: "([a-zA-Z0-9+/=\-:;,]+)"/) ||
      // HTML files generated by some versions of HTMLifier use an inline base64 URL called in a variable called "FILE"
      text.match(/^FILE = "(data:application\/octet-stream;base64,[a-zA-Z0-9+/=]+)",$/m)
    );
    if (dataURIMatch) {
      const dataURI = dataURIMatch[1];
      return unpackageBinaryBlob(decodeDataURI(dataURI), options);
    }

    // HTML files generated by some versions of HTMLifier store the project as fields in initOptions
    let htmlifierOptions = text.match(/<script>\nconst GENERATED = \d+\nconst initOptions = ({[\s\S]+})\ninit\(initOptions\)\n<\/script>/m);
    if (htmlifierOptions) {
      const htmlifierAssets = JSON.parse(htmlifierOptions[1]).assets;

      const compressedProjectData = htmlifierAssets.file;
      if (compressedProjectData) {
        // The project is a Scratch 1 project
        const decodedProjectData = decodeDataURI(compressedProjectData);
        return {
          type: 'sb',
          data: decodedProjectData
        };
      }

      // The project is a Scratch 3 project with assets listed individually in the JSON options
      // or the project was a Scratch 2 project which HTMLifier converts to Scratch 3
      const newZip = new JSZip();
      for (const name of Object.keys(htmlifierAssets)) {
        const nameInZip = name === 'project' ? 'project.json' : name;
        const dataURI = htmlifierAssets[name];
        newZip.file(nameInZip, decodeDataURI(dataURI));
      }

      return {
        type: 'sb3',
        data: await zipToArrayBuffer(newZip)
      };
    }

    // HTML files generated by older versions of HTMLifier with TYPE === "json" have PROJECT_JSON and ASSETS constants
    // https://github.com/SheepTester/htmlifier/blob/b80b860f64bf7c4a908f3c9e74bac6285b7a1687/hacky-file-getter.js#L166
    htmlifierOptions = text.match(/var TYPE = 'json',\nPROJECT_JSON = "([^"]*)",\nASSETS = ({[^}]*}),/m);
    if (htmlifierOptions) {
      const projectJSON = decodeDataURI(htmlifierOptions[1]);
      const assetsJSON = JSON.parse(htmlifierOptions[2]);

      const newZip = new JSZip();
      newZip.file('project.json', projectJSON);
      for (const name of Object.keys(assetsJSON)) {
        newZip.file(name, decodeDataURI(assetsJSON[name]));
      }

      return {
        type: 'sb3',
        data: await zipToArrayBuffer(newZip)
      };
    }

    // At this point, we couldn't find any data in the file.
    // Let's try to generate more useful error messages for some common intended failure cases.

    // If the file depends on "script.js" then it was packaged by TurboWarp Packager as a zip
    // and so it cannot be unpackaged with just the HTML file.
    if (text.includes('<script src="script.js"></script>')) {
      throw new Error('It looks like the project was packaged as a zip, but only the HTML file was provided. Open an issue including the URL where you got this file and we will manually unpackage it for you. This is a manual process for now.');
    }

    // Look for various hints that this is an export of the HTML after the project has loaded.
    if (
      // scratch-render-fonts will add this stylesheet:
      text.includes('<style class="scratch-render-styles"') ||
      // TurboWarp Packager's Scaffolding will add various elements:
      text.includes('<div class="sc-layers"') ||
      text.includes('<canvas class="sc-canvas"') ||
      text.includes('<div class="scratch-render-overlays"') ||
      text.includes('<div class="sc-monitor-overlay"')
    ) {
      throw new Error('It looks like you saved the HTML after the project loads. This does not work as the project data is removed from the HTML as the project loads to save memory. Open an issue including the URL where you got this file and we will manually unpackage it for you. This is a manual process for now.');
    }

    throw new Error('Input was not a zip and we could not find project.');
  };

  return unpackage;
}(typeof JSZip !== 'undefined' ? JSZip : null));

// Allow usage as Node.js dependency
if (typeof module !== 'undefined') {
  module.exports = unpackage;
}
