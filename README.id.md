# @djong/mcp

[![npm](https://img.shields.io/npm/v/%40djong%2Fmcp?style=flat-square&color=CB3837)](https://www.npmjs.com/package/@djong/mcp)

Server resmi Model Context Protocol (MCP) tanpa dependensi eksternal untuk ekosistem Djong.

Dibangun sepenuhnya di atas pustaka standar Node.js 22+ (`node:http`, `node:fs`, `node:path`, `node:readline`, `node:crypto`) tanpa dependensi runtime maupun development.

[English](README.md)

## Fitur Utama

- **Nol dependensi**: `"dependencies": {}` pada `package.json`.
- **Dua mode transport**:
  - **stdio** (bawaan): JSON-RPC 2.0 berbatas baris baru pada `stdin`/`stdout` (log diagnostik hanya ke `stderr`).
  - **Streamable HTTP** (`--http --port 3333`): endpoint `POST /mcp` dan `GET /health` pada `127.0.0.1` secara bawaan.
- **5 Tool Bawaan**:
  - `djong_list_ecosystem`: Katalog terstruktur seluruh framework Djong, CLI, server MCP, dan perintah instalasi registri resmi.
  - `djong_scaffold`: Membuat proyek awal tanpa dependensi (`js`, `py`, `php`, `net`, `go`, `rs`, `djong`) dengan pratinjau `dryRun` dan proteksi path traversal.
  - `djong_generate_action`: Menghasilkan kode aksi Zero-API RPC + validasi skema + definisi siap MCP untuk `js`, `py`, `php`, `net`, `go`, atau `rs`.
  - `djong_security_audit`: Memindai direktori terhadap kebocoran kredensial, berkas `.env`, literal metadata SSRF, fungsi berbahaya, serta jumlah dependensi eksternal pada manifes paket.
  - `djong_compare_framework`: Perbandingan trade-off teknis secara objektif antara framework Djong dan alternatif utama.
- **3 Resource Bawaan**:
  - `djong://ecosystem/catalog`
  - `djong://ecosystem/registries`
  - `djong://guides/security-checklist`
- **2 Prompt Bawaan**:
  - `djong_new_service`
  - `djong_security_review`

## Mulai Cepat

### Mode stdio (bawaan)

```bash
npx -y @djong/mcp
```

### Mode Streamable HTTP

```bash
npx -y @djong/mcp --http --port 3333
```

Pemeriksaan kesehatan server:

```bash
curl http://127.0.0.1:3333/health
```

## Konfigurasi Klien MCP

### Claude Desktop

Tambahkan pada `claude_desktop_config.json`:

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### Cursor

Tambahkan pada `.cursor/mcp.json`:

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### VS Code

Tambahkan pada `.vscode/mcp.json`:

```json
{
  "servers": {
    "djong": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

### Antigravity

Tambahkan pada konfigurasi MCP Antigravity (`mcp_config.json`):

```json
{
  "mcpServers": {
    "djong": {
      "command": "npx",
      "args": ["-y", "@djong/mcp"]
    }
  }
}
```

## Pengujian

Membutuhkan Node.js 22 atau lebih baru:

```bash
npm test
```

## Lisensi

MIT
