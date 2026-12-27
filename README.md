# CyberChef Lite

A lightweight, zero-dependency, offline-first CyberChef-style data transformation workbench built with vanilla HTML, CSS, and JavaScript.

## Run Locally

Because it has no build step or bundler, you can open it directly in any modern browser:

```bash
open /Users/paulcarnet/cyberchef/index.html
```

Or serve it on localhost (recommended for Web Crypto APIs such as SHA-256, HMAC, and AES-GCM in browsers that restrict `crypto.subtle` on `file://` URLs):

```bash
cd /Users/paulcarnet/cyberchef
python3 -m http.server 8080
# Then visit http://localhost:8080
```

## Run with Docker

Pull the prebuilt multi-arch image (`linux/amd64`, `linux/arm64`) published via GitHub Actions to GHCR:

```bash
docker run -d -p 8080:80 --name cyberchef-lite ghcr.io/paulcrnt/cyberchef-lite:latest
# Then visit http://localhost:8080
```

Or build locally:

```bash
cd /Users/paulcarnet/cyberchef
docker build -t cyberchef-lite:latest .
docker run -d -p 8080:80 --name cyberchef-lite cyberchef-lite:latest
```

## Features

- **4-Pane Workbench:** Searchable Operations catalog, drag-and-drop Recipe pipeline, Input, and Output.
- **40+ Built-in Operations:**
  - **Data Format:** Base64, Base32, Base58, Hex, Hexdump, Binary, Decimal, URL Encode/Decode, HTML Entities, Morse Code, JSON Beautify/Minify, JWT Decode, Escape/Unescape String.
  - **Encryption / Ciphers:** ROT13/Caesar, ROT47, Atbash, Vigenère, XOR, AES-GCM Encrypt/Decrypt.
  - **Hashing:** MD5, SHA-1, SHA-256, SHA-384, SHA-512, HMAC, CRC-32, Hash Analyser.
  - **Compression:** Gzip Compress/Decompress.
  - **Text & Strings:** Find/Replace (with Regex), Regex Extract, Change Case, Reverse, Sort Lines, Unique Lines, Filter Lines, Strip Whitespace, Line Numbers, Printable ASCII Strings.
  - **Extractors:** URLs, IPv4 Addresses, Email Addresses.
  - **Date / Time:** From/To UNIX Timestamp.
  - **Analysis:** Shannon Entropy, Character Frequency.
- **Recipe Controls:** Drag-and-drop reordering, enable/disable individual steps, breakpoints, step-by-step execution, Auto-Bake, JSON Export/Import, and shareable `#state=` URLs.
- **Magic Hints:** Automatically detects common encodings (JWT, Base64, Hex, Binary, URL-encoded, JSON, UNIX timestamp, Morse, HTML entities) and offers 1-click decoding.
- **Dark / Light Theme:** Toggleable and persisted in `localStorage`.

## Adding Your Own Operations

Open `operations.js` and append a new entry to the `OPERATIONS` array:

```js
{
  id: "my_custom_op",
  name: "My Custom Op",
  category: "Text & Strings",
  description: "Wraps text with a custom prefix.",
  args: [
    { key: "prefix", label: "Prefix", type: "text", default: ">> " }
  ],
  run(input, args) {
    return `${args.prefix}${input}`;
  }
}
```

Both synchronous and `async` `run(input, args)` functions are supported automatically.
