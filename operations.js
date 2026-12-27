/**
 * CyberChef Lite — Operations Registry
 *
 * Adding a new operation is as simple as appending an object to OPERATIONS:
 * {
 *   id: "my_op",
 *   name: "My Operation",
 *   category: "Text & Strings",
 *   description: "What it does.",
 *   args: [
 *     { key: "prefix", label: "Prefix", type: "text", default: "" },
 *     { key: "upper", label: "Uppercase", type: "boolean", default: false },
 *     { key: "mode", label: "Mode", type: "select", options: ["A", "B"], default: "A" }
 *   ],
 *   run(input, args) { // may also be async
 *     return args.prefix + (args.upper ? input.toUpperCase() : input);
 *   }
 * }
 */

(function (globalScope) {
  "use strict";

  const encoder = new TextEncoder();
  const decoder = new TextDecoder("utf-8", { fatal: false });

  /* ---------- Low-level Byte / Encoding Helpers ---------- */

  function strToBytes(str) {
    return encoder.encode(str);
  }

  function bytesToStr(bytes) {
    return decoder.decode(bytes);
  }

  function bytesToBase64(bytes, urlSafe = false, stripPad = false) {
    let bin = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    let out = btoa(bin);
    if (urlSafe) out = out.replace(/\+/g, "-").replace(/\//g, "_");
    if (stripPad) out = out.replace(/=+$/, "");
    return out;
  }

  function base64ToBytes(str) {
    let clean = str.replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
    while (clean.length % 4 !== 0) clean += "=";
    const bin = atob(clean);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function bytesToHex(bytes, delimiter = " ", prefix = "") {
    const parts = [];
    for (let i = 0; i < bytes.length; i++) {
      parts.push(prefix + bytes[i].toString(16).padStart(2, "0"));
    }
    return parts.join(delimiter);
  }

  function hexToBytes(str) {
    const clean = str
      .replace(/0x/gi, "")
      .replace(/\\x/gi, "")
      .replace(/[^0-9a-fA-F]/g, "");
    if (clean.length % 2 !== 0) {
      throw new Error("Hex string must have an even number of hex digits.");
    }
    const out = new Uint8Array(clean.length / 2);
    for (let i = 0; i < clean.length; i += 2) {
      out[i / 2] = parseInt(clean.slice(i, i + 2), 16);
    }
    return out;
  }

  function resolveDelimiter(name) {
    switch (name) {
      case "Space": return " ";
      case "None": return "";
      case "Colon": return ":";
      case "Comma": return ",";
      case "Newline": return "\n";
      case "0x": return " ";
      case "\\x": return "";
      default: return " ";
    }
  }

  /* ---------- Base32 (RFC 4648) ---------- */
  const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

  function bytesToBase32(bytes, pad = true) {
    let bits = 0;
    let value = 0;
    let output = "";
    for (let i = 0; i < bytes.length; i++) {
      value = (value << 8) | bytes[i];
      bits += 8;
      while (bits >= 5) {
        output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
        bits -= 5;
      }
    }
    if (bits > 0) {
      output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
    }
    if (pad) {
      while (output.length % 8 !== 0) output += "=";
    }
    return output;
  }

  function base32ToBytes(str) {
    const clean = str.toUpperCase().replace(/[\s=]+/g, "");
    let bits = 0;
    let value = 0;
    const out = [];
    for (let i = 0; i < clean.length; i++) {
      const idx = BASE32_ALPHABET.indexOf(clean[i]);
      if (idx === -1) throw new Error(`Invalid Base32 character: '${clean[i]}'`);
      value = (value << 5) | idx;
      bits += 5;
      if (bits >= 8) {
        out.push((value >>> (bits - 8)) & 255);
        bits -= 8;
      }
    }
    return new Uint8Array(out);
  }

  /* ---------- Base58 (Bitcoin) ---------- */
  const BASE58_ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

  function bytesToBase58(bytes) {
    if (bytes.length === 0) return "";
    const digits = [0];
    for (let i = 0; i < bytes.length; i++) {
      let carry = bytes[i];
      for (let j = 0; j < digits.length; j++) {
        carry += digits[j] << 8;
        digits[j] = carry % 58;
        carry = (carry / 58) | 0;
      }
      while (carry > 0) {
        digits.push(carry % 58);
        carry = (carry / 58) | 0;
      }
    }
    let zeros = 0;
    while (zeros < bytes.length && bytes[zeros] === 0) zeros++;
    let out = "1".repeat(zeros);
    for (let i = digits.length - 1; i >= 0; i--) {
      out += BASE58_ALPHABET[digits[i]];
    }
    return out;
  }

  function base58ToBytes(str) {
    const clean = str.trim();
    if (!clean) return new Uint8Array(0);
    const bytes = [0];
    for (let i = 0; i < clean.length; i++) {
      const val = BASE58_ALPHABET.indexOf(clean[i]);
      if (val === -1) throw new Error(`Invalid Base58 character: '${clean[i]}'`);
      let carry = val;
      for (let j = 0; j < bytes.length; j++) {
        carry += bytes[j] * 58;
        bytes[j] = carry & 0xff;
        carry >>= 8;
      }
      while (carry > 0) {
        bytes.push(carry & 0xff);
        carry >>= 8;
      }
    }
    let zeros = 0;
    while (zeros < clean.length && clean[zeros] === "1") zeros++;
    const res = new Uint8Array(zeros + bytes.length);
    for (let i = 0; i < bytes.length; i++) {
      res[zeros + i] = bytes[bytes.length - 1 - i];
    }
    return res;
  }

  /* ---------- Morse Code ---------- */
  const MORSE_MAP = {
    A: ".-", B: "-...", C: "-.-.", D: "-..", E: ".", F: "..-.",
    G: "--.", H: "....", I: "..", J: ".---", K: "-.-", L: ".-..",
    M: "--", N: "-.", O: "---", P: ".--.", Q: "--.-", R: ".-.",
    S: "...", T: "-", U: "..-", V: "...-", W: ".--", X: "-..-",
    Y: "-.--", Z: "--..",
    "0": "-----", "1": ".----", "2": "..---", "3": "...--", "4": "....-",
    "5": ".....", "6": "-....", "7": "--...", "8": "---..", "9": "----.",
    ".": ".-.-.-", ",": "--..--", "?": "..--..", "'": ".----.", "!": "-.-.--",
    "/": "-..-.", "(": "-.--.", ")": "-.--.-", "&": ".-...", ":": "---...",
    ";": "-.-.-.", "=": "-...-", "+": ".-.-.", "-": "-....-", "_": "..--.-",
    '"': ".-..-.", "$": "...-..-", "@": ".--.-."
  };
  const MORSE_REVERSE = Object.fromEntries(Object.entries(MORSE_MAP).map(([k, v]) => [v, k]));

  /* ---------- Pure-JS MD5 (RFC 1321) ---------- */
  function md5Bytes(inputBytes) {
    const s = [
      7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
      5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20, 5,  9, 14, 20,
      4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
      6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21
    ];
    const K = new Uint32Array(64);
    for (let i = 0; i < 64; i++) {
      K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 0x100000000) >>> 0;
    }

    const origLen = inputBytes.length;
    const bitLen = origLen * 8;
    const padLen = ((56 - ((origLen + 1) % 64)) + 64) % 64;
    const padded = new Uint8Array(origLen + 1 + padLen + 8);
    padded.set(inputBytes, 0);
    padded[origLen] = 0x80;
    const dv = new DataView(padded.buffer);
    dv.setUint32(padded.length - 8, bitLen >>> 0, true);
    dv.setUint32(padded.length - 4, Math.floor(bitLen / 0x100000000) >>> 0, true);

    let a0 = 0x67452301;
    let b0 = 0xefcdab89;
    let c0 = 0x98badcfe;
    let d0 = 0x10325476;

    const M = new Uint32Array(16);
    for (let offset = 0; offset < padded.length; offset += 64) {
      for (let j = 0; j < 16; j++) M[j] = dv.getUint32(offset + j * 4, true);
      let A = a0, B = b0, C = c0, D = d0;
      for (let i = 0; i < 64; i++) {
        let F, g;
        if (i < 16) {
          F = (B & C) | (~B & D);
          g = i;
        } else if (i < 32) {
          F = (D & B) | (~D & C);
          g = (5 * i + 1) % 16;
        } else if (i < 48) {
          F = B ^ C ^ D;
          g = (3 * i + 5) % 16;
        } else {
          F = C ^ (B | ~D);
          g = (7 * i) % 16;
        }
        F = (F + A + K[i] + M[g]) >>> 0;
        A = D;
        D = C;
        C = B;
        const rot = ((F << s[i]) | (F >>> (32 - s[i]))) >>> 0;
        B = (B + rot) >>> 0;
      }
      a0 = (a0 + A) >>> 0;
      b0 = (b0 + B) >>> 0;
      c0 = (c0 + C) >>> 0;
      d0 = (d0 + D) >>> 0;
    }

    const out = new Uint8Array(16);
    const outDv = new DataView(out.buffer);
    outDv.setUint32(0, a0, true);
    outDv.setUint32(4, b0, true);
    outDv.setUint32(8, c0, true);
    outDv.setUint32(12, d0, true);
    return bytesToHex(out, "");
  }

  /* ---------- CRC-32 (IEEE 802.3) ---------- */
  const CRC32_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) {
        c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      }
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32Hex(bytes) {
    let crc = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
    }
    return ((crc ^ 0xffffffff) >>> 0).toString(16).padStart(8, "0");
  }

  /* ---------- Web Crypto Helpers ---------- */
  function getCrypto() {
    if (globalScope.crypto && globalScope.crypto.subtle) return globalScope.crypto;
    throw new Error("Web Crypto API is unavailable in this environment.");
  }

  async function digestHex(algo, input) {
    const buf = await getCrypto().subtle.digest(algo, strToBytes(input));
    return bytesToHex(new Uint8Array(buf), "");
  }

  async function streamTransform(bytes, streamCtor, format) {
    if (typeof streamCtor === "undefined") {
      throw new Error("CompressionStream / DecompressionStream is not supported in this browser.");
    }
    const cs = new streamCtor(format);
    const writer = cs.writable.getWriter();
    writer.write(bytes);
    writer.close();
    const reader = cs.readable.getReader();
    const chunks = [];
    let total = 0;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const c of chunks) {
      out.set(c, offset);
      offset += c.length;
    }
    return out;
  }

  /* ---------- Operations Catalog ---------- */

  const OPERATIONS = [
    /* ===== DATA FORMAT ===== */
    {
      id: "to_base64",
      name: "To Base64",
      category: "Data Format",
      description: "Encode UTF-8 text into Base64.",
      args: [
        { key: "urlSafe", label: "URL-safe (- and _)", type: "boolean", default: false },
        { key: "stripPad", label: "Strip padding (=)", type: "boolean", default: false }
      ],
      run(input, args) {
        return bytesToBase64(strToBytes(input), args.urlSafe, args.stripPad);
      }
    },
    {
      id: "from_base64",
      name: "From Base64",
      category: "Data Format",
      description: "Decode Base64 (standard or URL-safe) into UTF-8 text.",
      args: [],
      run(input) {
        if (!input.trim()) return "";
        return bytesToStr(base64ToBytes(input));
      }
    },
    {
      id: "to_base32",
      name: "To Base32",
      category: "Data Format",
      description: "Encode UTF-8 text into RFC 4648 Base32.",
      args: [{ key: "pad", label: "Include padding (=)", type: "boolean", default: true }],
      run(input, args) {
        return bytesToBase32(strToBytes(input), args.pad);
      }
    },
    {
      id: "from_base32",
      name: "From Base32",
      category: "Data Format",
      description: "Decode RFC 4648 Base32 into UTF-8 text.",
      args: [],
      run(input) {
        if (!input.trim()) return "";
        return bytesToStr(base32ToBytes(input));
      }
    },
    {
      id: "to_base58",
      name: "To Base58",
      category: "Data Format",
      description: "Encode UTF-8 text into Bitcoin Base58.",
      args: [],
      run(input) {
        return bytesToBase58(strToBytes(input));
      }
    },
    {
      id: "from_base58",
      name: "From Base58",
      category: "Data Format",
      description: "Decode Bitcoin Base58 into UTF-8 text.",
      args: [],
      run(input) {
        if (!input.trim()) return "";
        return bytesToStr(base58ToBytes(input));
      }
    },
    {
      id: "to_hex",
      name: "To Hex",
      category: "Data Format",
      description: "Convert UTF-8 text into hexadecimal bytes.",
      args: [
        {
          key: "delimiter",
          label: "Delimiter",
          type: "select",
          options: ["Space", "None", "Colon", "Comma", "0x", "\\x"],
          default: "Space"
        },
        { key: "upper", label: "Uppercase", type: "boolean", default: false }
      ],
      run(input, args) {
        const prefix = args.delimiter === "0x" ? "0x" : args.delimiter === "\\x" ? "\\x" : "";
        const out = bytesToHex(strToBytes(input), resolveDelimiter(args.delimiter), prefix);
        return args.upper ? out.toUpperCase() : out;
      }
    },
    {
      id: "from_hex",
      name: "From Hex",
      category: "Data Format",
      description: "Convert hexadecimal bytes into UTF-8 text.",
      args: [],
      run(input) {
        if (!input.trim()) return "";
        return bytesToStr(hexToBytes(input));
      }
    },
    {
      id: "to_hexdump",
      name: "To Hexdump",
      category: "Data Format",
      description: "Format input bytes as a canonical 16-byte hexdump.",
      args: [{ key: "width", label: "Bytes per line", type: "number", default: 16 }],
      run(input, args) {
        const bytes = strToBytes(input);
        const width = Math.max(4, Math.min(32, Number(args.width) || 16));
        const lines = [];
        for (let i = 0; i < bytes.length; i += width) {
          const slice = bytes.subarray(i, i + width);
          const addr = i.toString(16).padStart(8, "0");
          const hexParts = [];
          let ascii = "";
          for (let j = 0; j < width; j++) {
            if (j < slice.length) {
              hexParts.push(slice[j].toString(16).padStart(2, "0"));
              ascii += slice[j] >= 0x20 && slice[j] <= 0x7e ? String.fromCharCode(slice[j]) : ".";
            } else {
              hexParts.push("  ");
            }
          }
          lines.push(`${addr}  ${hexParts.join(" ")}  |${ascii}|`);
        }
        return lines.join("\n");
      }
    },
    {
      id: "to_binary",
      name: "To Binary",
      category: "Data Format",
      description: "Convert UTF-8 bytes to 8-bit binary strings.",
      args: [
        { key: "delimiter", label: "Delimiter", type: "select", options: ["Space", "None", "Newline"], default: "Space" }
      ],
      run(input, args) {
        const bytes = strToBytes(input);
        const bits = [];
        for (let i = 0; i < bytes.length; i++) {
          bits.push(bytes[i].toString(2).padStart(8, "0"));
        }
        return bits.join(resolveDelimiter(args.delimiter));
      }
    },
    {
      id: "from_binary",
      name: "From Binary",
      category: "Data Format",
      description: "Convert 8-bit binary digits back to UTF-8 text.",
      args: [],
      run(input) {
        const clean = input.replace(/[^01]/g, "");
        if (!clean) return "";
        if (clean.length % 8 !== 0) {
          throw new Error("Binary input length must be a multiple of 8 bits.");
        }
        const out = new Uint8Array(clean.length / 8);
        for (let i = 0; i < clean.length; i += 8) {
          out[i / 8] = parseInt(clean.slice(i, i + 8), 2);
        }
        return bytesToStr(out);
      }
    },
    {
      id: "to_decimal",
      name: "To Decimal",
      category: "Data Format",
      description: "Convert UTF-8 bytes to decimal values.",
      args: [
        { key: "delimiter", label: "Delimiter", type: "select", options: ["Space", "Comma", "Newline"], default: "Space" }
      ],
      run(input, args) {
        return Array.from(strToBytes(input)).join(resolveDelimiter(args.delimiter));
      }
    },
    {
      id: "from_decimal",
      name: "From Decimal",
      category: "Data Format",
      description: "Convert decimal byte values back to UTF-8 text.",
      args: [],
      run(input) {
        const nums = input.trim().split(/[\s,;]+/).filter(Boolean);
        if (!nums.length) return "";
        const out = new Uint8Array(nums.length);
        for (let i = 0; i < nums.length; i++) {
          const n = Number(nums[i]);
          if (!Number.isInteger(n) || n < 0 || n > 255) {
            throw new Error(`Invalid byte value: '${nums[i]}'`);
          }
          out[i] = n;
        }
        return bytesToStr(out);
      }
    },
    {
      id: "url_encode",
      name: "URL Encode",
      category: "Data Format",
      description: "Percent-encode text for URLs.",
      args: [{ key: "encodeAll", label: "Encode all characters", type: "boolean", default: false }],
      run(input, args) {
        if (!args.encodeAll) return encodeURIComponent(input);
        return Array.from(strToBytes(input))
          .map((b) => "%" + b.toString(16).toUpperCase().padStart(2, "0"))
          .join("");
      }
    },
    {
      id: "url_decode",
      name: "URL Decode",
      category: "Data Format",
      description: "Decode percent-encoded URL strings.",
      args: [{ key: "plusToSpace", label: "Convert + to space", type: "boolean", default: true }],
      run(input, args) {
        const s = args.plusToSpace ? input.replace(/\+/g, " ") : input;
        return decodeURIComponent(s);
      }
    },
    {
      id: "html_encode",
      name: "HTML Entity Encode",
      category: "Data Format",
      description: "Escape special HTML characters (&, <, >, \", ').",
      args: [],
      run(input) {
        return input
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;")
          .replace(/'/g, "&#39;");
      }
    },
    {
      id: "html_decode",
      name: "HTML Entity Decode",
      category: "Data Format",
      description: "Decode named and numeric HTML entities.",
      args: [],
      run(input) {
        const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: "\u00a0" };
        return input.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[a-zA-Z]+);/g, (m, code) => {
          if (code.startsWith("#x") || code.startsWith("#X")) {
            return String.fromCodePoint(parseInt(code.slice(2), 16));
          }
          if (code.startsWith("#")) {
            return String.fromCodePoint(parseInt(code.slice(1), 10));
          }
          return named[code] !== undefined ? named[code] : m;
        });
      }
    },
    {
      id: "to_morse",
      name: "To Morse Code",
      category: "Data Format",
      description: "Convert text to International Morse Code.",
      args: [],
      run(input) {
        return input
          .toUpperCase()
          .split(/\s+/)
          .map((word) =>
            word
              .split("")
              .map((ch) => MORSE_MAP[ch] || ch)
              .join(" ")
          )
          .join(" / ");
      }
    },
    {
      id: "from_morse",
      name: "From Morse Code",
      category: "Data Format",
      description: "Decode International Morse Code (words separated by /).",
      args: [],
      run(input) {
        return input
          .trim()
          .split(/\s*\/\s*|\s{3,}/)
          .map((word) =>
            word
              .trim()
              .split(/\s+/)
              .map((sym) => MORSE_REVERSE[sym] || sym)
              .join("")
          )
          .join(" ");
      }
    },
    {
      id: "json_beautify",
      name: "JSON Beautify",
      category: "Data Format",
      description: "Pretty-print valid JSON with configurable indentation.",
      args: [
        { key: "indent", label: "Spaces", type: "number", default: 2 },
        { key: "sortKeys", label: "Sort keys alphabetically", type: "boolean", default: false }
      ],
      run(input, args) {
        if (!input.trim()) return "";
        const parsed = JSON.parse(input);
        const sortObj = (v) => {
          if (Array.isArray(v)) return v.map(sortObj);
          if (v && typeof v === "object") {
            return Object.keys(v)
              .sort()
              .reduce((acc, k) => {
                acc[k] = sortObj(v[k]);
                return acc;
              }, {});
          }
          return v;
        };
        const value = args.sortKeys ? sortObj(parsed) : parsed;
        return JSON.stringify(value, null, Math.max(0, Math.min(8, Number(args.indent) || 2)));
      }
    },
    {
      id: "json_minify",
      name: "JSON Minify",
      category: "Data Format",
      description: "Compact JSON by removing insignificant whitespace.",
      args: [],
      run(input) {
        if (!input.trim()) return "";
        return JSON.stringify(JSON.parse(input));
      }
    },
    {
      id: "jwt_decode",
      name: "JWT Decode",
      category: "Data Format",
      description: "Decode a JSON Web Token header & payload (without verifying signature).",
      args: [],
      run(input) {
        const token = input.trim();
        if (!token) return "";
        const parts = token.split(".");
        if (parts.length < 2) throw new Error("Not a valid JWT (expected at least 2 dot-separated parts).");
        const header = JSON.parse(bytesToStr(base64ToBytes(parts[0])));
        const payload = JSON.parse(bytesToStr(base64ToBytes(parts[1])));
        const timeNotes = {};
        for (const k of ["iat", "exp", "nbf"]) {
          if (typeof payload[k] === "number") {
            timeNotes[k] = new Date(payload[k] * 1000).toISOString();
          }
        }
        return JSON.stringify(
          {
            header,
            payload,
            ...(Object.keys(timeNotes).length ? { timestamps_utc: timeNotes } : {}),
            signature_present: Boolean(parts[2])
          },
          null,
          2
        );
      }
    },
    {
      id: "escape_string",
      name: "Escape String",
      category: "Data Format",
      description: "Escape newlines, tabs, quotes, and control characters.",
      args: [],
      run(input) {
        return JSON.stringify(input).slice(1, -1);
      }
    },
    {
      id: "unescape_string",
      name: "Unescape String",
      category: "Data Format",
      description: "Unescape C/JSON escape sequences (\\n, \\t, \\uXXXX, etc.).",
      args: [],
      run(input) {
        return JSON.parse(`"${input.replace(/(?<!\\)"/g, '\\"')}"`);
      }
    },

    /* ===== ENCRYPTION / CIPHERS ===== */
    {
      id: "rot13",
      name: "ROT13 / Caesar Cipher",
      category: "Encryption / Ciphers",
      description: "Shift ASCII letters by a configurable offset (default 13).",
      args: [
        { key: "amount", label: "Shift amount", type: "number", default: 13 },
        { key: "rotateNumbers", label: "Rotate digits (0-9)", type: "boolean", default: false }
      ],
      run(input, args) {
        const shift = ((Number(args.amount) || 0) % 26 + 26) % 26;
        const numShift = ((Number(args.amount) || 0) % 10 + 10) % 10;
        return input.replace(/[a-zA-Z0-9]/g, (ch) => {
          const code = ch.charCodeAt(0);
          if (code >= 65 && code <= 90) return String.fromCharCode(((code - 65 + shift) % 26) + 65);
          if (code >= 97 && code <= 122) return String.fromCharCode(((code - 97 + shift) % 26) + 97);
          if (args.rotateNumbers && code >= 48 && code <= 57) {
            return String.fromCharCode(((code - 48 + numShift) % 10) + 48);
          }
          return ch;
        });
      }
    },
    {
      id: "rot47",
      name: "ROT47",
      category: "Encryption / Ciphers",
      description: "Rotate printable ASCII characters (33-126) by 47 positions.",
      args: [],
      run(input) {
        return input.replace(/[!-~]/g, (ch) =>
          String.fromCharCode(33 + ((ch.charCodeAt(0) - 33 + 47) % 94))
        );
      }
    },
    {
      id: "atbash",
      name: "Atbash Cipher",
      category: "Encryption / Ciphers",
      description: "Mirror each letter of the alphabet (A↔Z, B↔Y).",
      args: [],
      run(input) {
        return input.replace(/[a-zA-Z]/g, (ch) => {
          const code = ch.charCodeAt(0);
          if (code >= 65 && code <= 90) return String.fromCharCode(155 - code);
          return String.fromCharCode(219 - code);
        });
      }
    },
    {
      id: "vigenere",
      name: "Vigenère Cipher",
      category: "Encryption / Ciphers",
      description: "Encode or decode text with a Vigenère keyword.",
      args: [
        { key: "key", label: "Keyword", type: "text", default: "KEY" },
        { key: "mode", label: "Mode", type: "select", options: ["Encode", "Decode"], default: "Encode" }
      ],
      run(input, args) {
        const cleanKey = (args.key || "").toUpperCase().replace(/[^A-Z]/g, "");
        if (!cleanKey) throw new Error("Vigenère keyword must contain at least one letter A-Z.");
        const dir = args.mode === "Decode" ? -1 : 1;
        let ki = 0;
        return input.replace(/[a-zA-Z]/g, (ch) => {
          const base = ch <= "Z" ? 65 : 97;
          const shift = cleanKey.charCodeAt(ki++ % cleanKey.length) - 65;
          const next = ((ch.charCodeAt(0) - base + dir * shift) % 26 + 26) % 26;
          return String.fromCharCode(base + next);
        });
      }
    },
    {
      id: "xor",
      name: "XOR",
      category: "Encryption / Ciphers",
      description: "Byte-wise XOR with a UTF-8 or Hex key.",
      args: [
        { key: "key", label: "Key", type: "text", default: "secret" },
        { key: "keyFormat", label: "Key format", type: "select", options: ["UTF-8", "Hex"], default: "UTF-8" },
        { key: "inputFormat", label: "Input format", type: "select", options: ["UTF-8", "Hex"], default: "UTF-8" },
        { key: "outputFormat", label: "Output format", type: "select", options: ["UTF-8", "Hex"], default: "Hex" }
      ],
      run(input, args) {
        if (!input) return "";
        const keyBytes = args.keyFormat === "Hex" ? hexToBytes(args.key || "") : strToBytes(args.key || "");
        if (!keyBytes.length) throw new Error("XOR key cannot be empty.");
        const inBytes = args.inputFormat === "Hex" ? hexToBytes(input) : strToBytes(input);
        const out = new Uint8Array(inBytes.length);
        for (let i = 0; i < inBytes.length; i++) {
          out[i] = inBytes[i] ^ keyBytes[i % keyBytes.length];
        }
        return args.outputFormat === "Hex" ? bytesToHex(out, "") : bytesToStr(out);
      }
    },
    {
      id: "aes_gcm_encrypt",
      name: "AES-GCM Encrypt",
      category: "Encryption / Ciphers",
      description: "Encrypt text with AES-256-GCM (PBKDF2 key derivation) → Base64 payload.",
      args: [{ key: "passphrase", label: "Passphrase", type: "text", default: "my-passphrase" }],
      async run(input, args) {
        const cryptoApi = getCrypto();
        if (!args.passphrase) throw new Error("Passphrase cannot be empty.");
        const salt = cryptoApi.getRandomValues(new Uint8Array(16));
        const iv = cryptoApi.getRandomValues(new Uint8Array(12));
        const baseKey = await cryptoApi.subtle.importKey(
          "raw", strToBytes(args.passphrase), "PBKDF2", false, ["deriveKey"]
        );
        const key = await cryptoApi.subtle.deriveKey(
          { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
          baseKey,
          { name: "AES-GCM", length: 256 },
          false,
          ["encrypt"]
        );
        const cipherBuf = await cryptoApi.subtle.encrypt(
          { name: "AES-GCM", iv },
          key,
          strToBytes(input)
        );
        const cipher = new Uint8Array(cipherBuf);
        const combined = new Uint8Array(salt.length + iv.length + cipher.length);
        combined.set(salt, 0);
        combined.set(iv, 16);
        combined.set(cipher, 28);
        return bytesToBase64(combined);
      }
    },
    {
      id: "aes_gcm_decrypt",
      name: "AES-GCM Decrypt",
      category: "Encryption / Ciphers",
      description: "Decrypt a Base64 payload produced by AES-GCM Encrypt.",
      args: [{ key: "passphrase", label: "Passphrase", type: "text", default: "my-passphrase" }],
      async run(input, args) {
        const cryptoApi = getCrypto();
        if (!input.trim()) return "";
        if (!args.passphrase) throw new Error("Passphrase cannot be empty.");
        const combined = base64ToBytes(input);
        if (combined.length < 29) throw new Error("Ciphertext payload is too short.");
        const salt = combined.subarray(0, 16);
        const iv = combined.subarray(16, 28);
        const cipher = combined.subarray(28);
        const baseKey = await cryptoApi.subtle.importKey(
          "raw", strToBytes(args.passphrase), "PBKDF2", false, ["deriveKey"]
        );
        const key = await cryptoApi.subtle.deriveKey(
          { name: "PBKDF2", salt, iterations: 100000, hash: "SHA-256" },
          baseKey,
          { name: "AES-GCM", length: 256 },
          false,
          ["decrypt"]
        );
        const plainBuf = await cryptoApi.subtle.decrypt({ name: "AES-GCM", iv }, key, cipher);
        return bytesToStr(new Uint8Array(plainBuf));
      }
    },

    /* ===== HASHING ===== */
    {
      id: "md5",
      name: "MD5",
      category: "Hashing",
      description: "Compute the MD5 message digest (hex).",
      args: [],
      run(input) {
        return md5Bytes(strToBytes(input));
      }
    },
    {
      id: "sha1",
      name: "SHA-1",
      category: "Hashing",
      description: "Compute the SHA-1 digest (hex).",
      args: [],
      async run(input) {
        return digestHex("SHA-1", input);
      }
    },
    {
      id: "sha256",
      name: "SHA-256",
      category: "Hashing",
      description: "Compute the SHA-256 digest (hex).",
      args: [],
      async run(input) {
        return digestHex("SHA-256", input);
      }
    },
    {
      id: "sha384",
      name: "SHA-384",
      category: "Hashing",
      description: "Compute the SHA-384 digest (hex).",
      args: [],
      async run(input) {
        return digestHex("SHA-384", input);
      }
    },
    {
      id: "sha512",
      name: "SHA-512",
      category: "Hashing",
      description: "Compute the SHA-512 digest (hex).",
      args: [],
      async run(input) {
        return digestHex("SHA-512", input);
      }
    },
    {
      id: "hmac",
      name: "HMAC",
      category: "Hashing",
      description: "Compute an HMAC signature using SHA-256, SHA-512, or SHA-1.",
      args: [
        { key: "key", label: "Secret key", type: "text", default: "secret" },
        { key: "algo", label: "Hash", type: "select", options: ["SHA-256", "SHA-512", "SHA-1"], default: "SHA-256" }
      ],
      async run(input, args) {
        const cryptoApi = getCrypto();
        const cryptoKey = await cryptoApi.subtle.importKey(
          "raw",
          strToBytes(args.key || ""),
          { name: "HMAC", hash: args.algo || "SHA-256" },
          false,
          ["sign"]
        );
        const sig = await cryptoApi.subtle.sign("HMAC", cryptoKey, strToBytes(input));
        return bytesToHex(new Uint8Array(sig), "");
      }
    },
    {
      id: "crc32",
      name: "CRC-32 Checksum",
      category: "Hashing",
      description: "Compute the IEEE 802.3 CRC-32 checksum (hex).",
      args: [],
      run(input) {
        return crc32Hex(strToBytes(input));
      }
    },
    {
      id: "analyse_hash",
      name: "Analyse Hash",
      category: "Hashing",
      description: "Identify likely hash algorithms from a hex or modular hash string.",
      args: [],
      run(input) {
        const s = input.trim();
        if (!s) return "";
        const hexOnly = /^[0-9a-fA-F]+$/.test(s);
        const bitLen = hexOnly ? s.length * 4 : null;
        const guesses = [];
        if (s.startsWith("$2a$") || s.startsWith("$2b$") || s.startsWith("$2y$")) guesses.push("bcrypt");
        else if (s.startsWith("$argon2")) guesses.push("Argon2");
        else if (s.startsWith("$6$")) guesses.push("SHA-512 crypt");
        else if (s.startsWith("$5$")) guesses.push("SHA-256 crypt");
        else if (hexOnly) {
          const map = {
            8: ["CRC-32", "Adler-32"],
            32: ["MD5", "MD4", "NTLM"],
            40: ["SHA-1", "RIPEMD-160"],
            56: ["SHA-224", "SHA3-224"],
            64: ["SHA-256", "SHA3-256", "BLAKE2s"],
            96: ["SHA-384", "SHA3-384"],
            128: ["SHA-512", "SHA3-512", "BLAKE2b", "Whirlpool"]
          };
          if (map[s.length]) guesses.push(...map[s.length]);
        }
        return [
          `Input length : ${s.length} chars`,
          `Hexadecimal  : ${hexOnly ? "Yes" : "No"}`,
          ...(bitLen ? [`Bit length   : ${bitLen} bits`] : []),
          `Possible types: ${guesses.length ? guesses.join(", ") : "Unknown"}`
        ].join("\n");
      }
    },

    /* ===== COMPRESSION ===== */
    {
      id: "gzip_compress",
      name: "Gzip Compress",
      category: "Compression",
      description: "Compress UTF-8 text with Gzip and output Base64 or Hex.",
      args: [
        { key: "format", label: "Output encoding", type: "select", options: ["Base64", "Hex"], default: "Base64" }
      ],
      async run(input, args) {
        const compressed = await streamTransform(strToBytes(input), globalScope.CompressionStream, "gzip");
        return args.format === "Hex" ? bytesToHex(compressed, "") : bytesToBase64(compressed);
      }
    },
    {
      id: "gzip_decompress",
      name: "Gzip Decompress",
      category: "Compression",
      description: "Decompress Base64 or Hex Gzip data back to UTF-8 text.",
      args: [
        { key: "format", label: "Input encoding", type: "select", options: ["Base64", "Hex"], default: "Base64" }
      ],
      async run(input, args) {
        if (!input.trim()) return "";
        const bytes = args.format === "Hex" ? hexToBytes(input) : base64ToBytes(input);
        const out = await streamTransform(bytes, globalScope.DecompressionStream, "gzip");
        return bytesToStr(out);
      }
    },

    /* ===== TEXT & STRINGS ===== */
    {
      id: "find_replace",
      name: "Find / Replace",
      category: "Text & Strings",
      description: "Replace matching text using plain strings or Regular Expressions.",
      args: [
        { key: "find", label: "Find", type: "text", default: "" },
        { key: "replace", label: "Replace with", type: "text", default: "" },
        { key: "regex", label: "Use Regex", type: "boolean", default: false },
        { key: "ignoreCase", label: "Ignore case", type: "boolean", default: false }
      ],
      run(input, args) {
        if (!args.find) return input;
        const flags = "g" + (args.ignoreCase ? "i" : "");
        const pattern = args.regex
          ? new RegExp(args.find, flags)
          : new RegExp(args.find.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), flags);
        return input.replace(pattern, args.replace || "");
      }
    },
    {
      id: "regex_extract",
      name: "Regular Expression Extract",
      category: "Text & Strings",
      description: "Extract all matches of a regular expression, one per line.",
      args: [
        { key: "pattern", label: "Regex pattern", type: "text", default: "\\w+" },
        { key: "ignoreCase", label: "Ignore case", type: "boolean", default: false },
        { key: "unique", label: "Unique matches only", type: "boolean", default: false }
      ],
      run(input, args) {
        if (!args.pattern) return "";
        const re = new RegExp(args.pattern, "gm" + (args.ignoreCase ? "i" : ""));
        const matches = Array.from(input.matchAll(re), (m) => m[0]);
        const list = args.unique ? Array.from(new Set(matches)) : matches;
        return list.join("\n");
      }
    },
    {
      id: "change_case",
      name: "Change Case",
      category: "Text & Strings",
      description: "Convert text between UPPER, lower, Title, camelCase, snake_case, and kebab-case.",
      args: [
        {
          key: "mode",
          label: "Case",
          type: "select",
          options: ["UPPERCASE", "lowercase", "Title Case", "camelCase", "snake_case", "kebab-case"],
          default: "UPPERCASE"
        }
      ],
      run(input, args) {
        switch (args.mode) {
          case "UPPERCASE": return input.toUpperCase();
          case "lowercase": return input.toLowerCase();
          case "Title Case": return input.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
          case "camelCase":
            return input
              .replace(/[^a-zA-Z0-9]+(.)/g, (_, c) => c.toUpperCase())
              .replace(/^[A-Z]/, (c) => c.toLowerCase());
          case "snake_case":
            return input
              .replace(/([a-z])([A-Z])/g, "$1_$2")
              .replace(/[^a-zA-Z0-9]+/g, "_")
              .replace(/^_|_$/g, "")
              .toLowerCase();
          case "kebab-case":
            return input
              .replace(/([a-z])([A-Z])/g, "$1-$2")
              .replace(/[^a-zA-Z0-9]+/g, "-")
              .replace(/^-|-$/g, "")
              .toLowerCase();
          default: return input;
        }
      }
    },
    {
      id: "reverse",
      name: "Reverse",
      category: "Text & Strings",
      description: "Reverse characters or reverse line order.",
      args: [
        { key: "by", label: "Reverse by", type: "select", options: ["Character", "Line"], default: "Character" }
      ],
      run(input, args) {
        if (args.by === "Line") return input.split("\n").reverse().join("\n");
        return Array.from(input).reverse().join("");
      }
    },
    {
      id: "sort_lines",
      name: "Sort Lines",
      category: "Text & Strings",
      description: "Sort lines alphabetically, numerically, or by length.",
      args: [
        { key: "order", label: "Order", type: "select", options: ["A → Z", "Z → A", "Numeric", "Length"], default: "A → Z" },
        { key: "ignoreCase", label: "Ignore case", type: "boolean", default: true }
      ],
      run(input, args) {
        const lines = input.split("\n");
        const cmp = (a, b) => {
          if (args.order === "Numeric") return parseFloat(a) - parseFloat(b);
          if (args.order === "Length") return a.length - b.length;
          const aa = args.ignoreCase ? a.toLowerCase() : a;
          const bb = args.ignoreCase ? b.toLowerCase() : b;
          const res = aa.localeCompare(bb);
          return args.order === "Z → A" ? -res : res;
        };
        return lines.sort(cmp).join("\n");
      }
    },
    {
      id: "unique_lines",
      name: "Unique Lines",
      category: "Text & Strings",
      description: "Remove duplicate lines, optionally showing counts.",
      args: [{ key: "showCount", label: "Show counts", type: "boolean", default: false }],
      run(input, args) {
        const lines = input.split("\n");
        if (!args.showCount) return Array.from(new Set(lines)).join("\n");
        const counts = new Map();
        for (const l of lines) counts.set(l, (counts.get(l) || 0) + 1);
        return Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .map(([line, count]) => `${String(count).padStart(5, " ")}  ${line}`)
          .join("\n");
      }
    },
    {
      id: "filter_lines",
      name: "Filter Lines",
      category: "Text & Strings",
      description: "Keep or remove lines matching a substring or regex.",
      args: [
        { key: "query", label: "Match pattern", type: "text", default: "" },
        { key: "invert", label: "Remove matching lines", type: "boolean", default: false },
        { key: "regex", label: "Use Regex", type: "boolean", default: false }
      ],
      run(input, args) {
        if (!args.query) return input;
        const re = args.regex ? new RegExp(args.query) : null;
        return input
          .split("\n")
          .filter((line) => {
            const matched = re ? re.test(line) : line.includes(args.query);
            return args.invert ? !matched : matched;
          })
          .join("\n");
      }
    },
    {
      id: "strip_whitespace",
      name: "Strip Whitespace",
      category: "Text & Strings",
      description: "Trim lines, collapse spaces, remove empty lines, or strip all whitespace.",
      args: [
        {
          key: "mode",
          label: "Mode",
          type: "select",
          options: ["Trim each line", "Remove empty lines", "Collapse spaces", "Remove all whitespace"],
          default: "Trim each line"
        }
      ],
      run(input, args) {
        switch (args.mode) {
          case "Trim each line": return input.split("\n").map((l) => l.trim()).join("\n");
          case "Remove empty lines": return input.split("\n").filter((l) => l.trim() !== "").join("\n");
          case "Collapse spaces": return input.replace(/[ \t]+/g, " ");
          case "Remove all whitespace": return input.replace(/\s+/g, "");
          default: return input;
        }
      }
    },
    {
      id: "add_line_numbers",
      name: "Add Line Numbers",
      category: "Text & Strings",
      description: "Prefix each line with its line number.",
      args: [{ key: "start", label: "Start at", type: "number", default: 1 }],
      run(input, args) {
        const start = Number(args.start) || 1;
        const lines = input.split("\n");
        const width = String(start + lines.length - 1).length;
        return lines.map((l, i) => `${String(start + i).padStart(width, " ")} | ${l}`).join("\n");
      }
    },
    {
      id: "extract_strings",
      name: "Strings (Printable ASCII)",
      category: "Text & Strings",
      description: "Extract contiguous runs of printable ASCII characters.",
      args: [{ key: "minLen", label: "Minimum length", type: "number", default: 4 }],
      run(input, args) {
        const min = Math.max(1, Number(args.minLen) || 4);
        const re = new RegExp(`[\\x20-\\x7E]{${min},}`, "g");
        return (input.match(re) || []).join("\n");
      }
    },

    /* ===== EXTRACTORS ===== */
    {
      id: "extract_urls",
      name: "Extract URLs",
      category: "Extractors",
      description: "Extract all http(s) URLs from text.",
      args: [{ key: "unique", label: "Unique only", type: "boolean", default: true }],
      run(input, args) {
        const matches = input.match(/https?:\/\/[^\s"'<>()]+/gi) || [];
        return (args.unique ? Array.from(new Set(matches)) : matches).join("\n");
      }
    },
    {
      id: "extract_ips",
      name: "Extract IP Addresses",
      category: "Extractors",
      description: "Extract IPv4 addresses from text.",
      args: [{ key: "unique", label: "Unique only", type: "boolean", default: true }],
      run(input, args) {
        const matches = input.match(/\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b/g) || [];
        return (args.unique ? Array.from(new Set(matches)) : matches).join("\n");
      }
    },
    {
      id: "extract_emails",
      name: "Extract Email Addresses",
      category: "Extractors",
      description: "Extract email addresses from text.",
      args: [{ key: "unique", label: "Unique only", type: "boolean", default: true }],
      run(input, args) {
        const matches = input.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || [];
        return (args.unique ? Array.from(new Set(matches)) : matches).join("\n");
      }
    },

    /* ===== DATE / TIME ===== */
    {
      id: "from_unix_timestamp",
      name: "From UNIX Timestamp",
      category: "Date / Time",
      description: "Convert a UNIX epoch timestamp (seconds or milliseconds) to human-readable UTC/ISO dates.",
      args: [
        { key: "units", label: "Units", type: "select", options: ["Auto", "Seconds", "Milliseconds"], default: "Auto" }
      ],
      run(input, args) {
        const s = input.trim();
        if (!s) return "";
        const num = Number(s);
        if (!Number.isFinite(num)) throw new Error(`Invalid numeric timestamp: '${s}'`);
        let ms = num;
        if (args.units === "Seconds" || (args.units === "Auto" && Math.abs(num) < 1e11)) {
          ms = num * 1000;
        }
        const d = new Date(ms);
        if (Number.isNaN(d.getTime())) throw new Error("Timestamp out of range.");
        return [
          `ISO 8601 : ${d.toISOString()}`,
          `UTC      : ${d.toUTCString()}`,
          `Local    : ${d.toString()}`
        ].join("\n");
      }
    },
    {
      id: "to_unix_timestamp",
      name: "To UNIX Timestamp",
      category: "Date / Time",
      description: "Convert a date/time string into UNIX epoch seconds and milliseconds.",
      args: [],
      run(input) {
        const s = input.trim();
        if (!s) return "";
        const ms = Date.parse(s);
        if (Number.isNaN(ms)) throw new Error(`Could not parse date: '${s}'`);
        return [
          `Seconds      : ${Math.floor(ms / 1000)}`,
          `Milliseconds : ${ms}`
        ].join("\n");
      }
    },

    /* ===== ANALYSIS ===== */
    {
      id: "entropy",
      name: "Shannon Entropy",
      category: "Analysis",
      description: "Calculate byte-level Shannon entropy (0.0 to 8.0 bits/byte).",
      args: [],
      run(input) {
        const bytes = strToBytes(input);
        if (!bytes.length) return "Length: 0 bytes\nEntropy: 0.0000 bits/byte";
        const freq = new Uint32Array(256);
        for (let i = 0; i < bytes.length; i++) freq[bytes[i]]++;
        let H = 0;
        for (let i = 0; i < 256; i++) {
          if (freq[i] === 0) continue;
          const p = freq[i] / bytes.length;
          H -= p * Math.log2(p);
        }
        const barLen = Math.round((H / 8) * 24);
        const bar = "█".repeat(barLen) + "░".repeat(24 - barLen);
        let note = "Low (repetitive / structured text)";
        if (H >= 7.2) note = "Very high (likely compressed, encrypted, or random)";
        else if (H >= 5.5) note = "High (encoded or dense data)";
        else if (H >= 3.5) note = "Moderate (typical natural language / source code)";
        return [
          `Byte length : ${bytes.length}`,
          `Entropy     : ${H.toFixed(4)} / 8.0000 bits/byte`,
          `Scale       : [${bar}]`,
          `Assessment  : ${note}`
        ].join("\n");
      }
    },
    {
      id: "frequency_analysis",
      name: "Frequency Analysis",
      category: "Analysis",
      description: "Show the most frequent characters in the input.",
      args: [{ key: "top", label: "Top N characters", type: "number", default: 20 }],
      run(input, args) {
        if (!input) return "";
        const counts = new Map();
        const chars = Array.from(input);
        for (const ch of chars) counts.set(ch, (counts.get(ch) || 0) + 1);
        const limit = Math.max(1, Number(args.top) || 20);
        return Array.from(counts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, limit)
          .map(([ch, c]) => {
            const label = ch === "\n" ? "\\n" : ch === "\t" ? "\\t" : ch === " " ? "<space>" : ch;
            const pct = ((c / chars.length) * 100).toFixed(2).padStart(6, " ");
            return `${label.padEnd(8, " ")}  ${String(c).padStart(6, " ")}  (${pct}%)`;
          })
          .join("\n");
      }
    }
  ];

  /* ---------- Magic Auto-Detector ---------- */

  function detectMagic(input) {
    const s = (input || "").trim();
    if (!s || s.length < 4) return [];
    const hints = [];

    // JWT
    if (/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]*$/.test(s)) {
      hints.push({ opId: "jwt_decode", label: "Decode JWT" });
    }

    // JSON
    if ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith("[") && s.endsWith("]"))) {
      try {
        JSON.parse(s);
        hints.push({ opId: "json_beautify", label: "Beautify JSON" });
      } catch (_) {}
    }

    // URL encoded
    if (/%[0-9A-Fa-f]{2}/.test(s)) {
      try {
        if (decodeURIComponent(s) !== s) {
          hints.push({ opId: "url_decode", label: "URL Decode" });
        }
      } catch (_) {}
    }

    // Binary
    if (/^[01\s]+$/.test(s)) {
      const bits = s.replace(/\s+/g, "");
      if (bits.length >= 8 && bits.length % 8 === 0) {
        hints.push({ opId: "from_binary", label: "From Binary" });
      }
    }

    // Hex
    if (/^(?:(?:0x|\\x)?[0-9a-fA-F]{2}[\s,:;-]*)+$/.test(s)) {
      const hex = s.replace(/0x|\\x|[\s,:;-]/gi, "");
      if (hex.length >= 8 && hex.length % 2 === 0 && !/^[01]+$/.test(hex)) {
        hints.push({ opId: "from_hex", label: "From Hex" });
      }
    }

    // Base64
    if (/^[A-Za-z0-9+/_-]{8,}={0,2}$/.test(s.replace(/\s+/g, "")) && s.length % 4 === 0) {
      try {
        const bytes = base64ToBytes(s);
        let printable = 0;
        for (let i = 0; i < bytes.length; i++) {
          if ((bytes[i] >= 0x20 && bytes[i] <= 0x7e) || bytes[i] === 9 || bytes[i] === 10 || bytes[i] === 13) {
            printable++;
          }
        }
        if (bytes.length > 0 && printable / bytes.length >= 0.85) {
          hints.push({ opId: "from_base64", label: "From Base64" });
        }
      } catch (_) {}
    }

    // UNIX timestamp
    if (/^\d{10}(\d{3})?$/.test(s)) {
      hints.push({ opId: "from_unix_timestamp", label: "From UNIX Timestamp" });
    }

    // Morse code
    if (/^[.\-\s/]+$/.test(s) && /[.-]/.test(s)) {
      hints.push({ opId: "from_morse", label: "From Morse Code" });
    }

    // HTML entities
    if (/&(#x[0-9a-fA-F]+|#[0-9]+|amp|lt|gt|quot|apos|nbsp);/.test(s)) {
      hints.push({ opId: "html_decode", label: "HTML Decode" });
    }

    return hints.slice(0, 3);
  }

  const api = {
    OPERATIONS,
    detectMagic,
    getOperationById(id) {
      return OPERATIONS.find((op) => op.id === id) || null;
    }
  };

  globalScope.CyberChefOps = api;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})(typeof window !== "undefined" ? window : globalThis);
