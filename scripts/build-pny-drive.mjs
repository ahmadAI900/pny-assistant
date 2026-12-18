#!/usr/bin/env node
// Build PNYdive (vendor/pny-dive) and stage the binary where Tauri's
// externalBin expects it: src-tauri/bin/pny-drive-<target-triple>[.exe].
// Same shape as the llama.cpp sidecar staging, so the bundle step finds it.
import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const exe = process.platform === 'win32' ? '.exe' : ''
const triple =
  process.platform === 'win32'
    ? 'x86_64-pc-windows-msvc'
    : process.platform === 'darwin'
      ? process.arch === 'arm64' ? 'aarch64-apple-darwin' : 'x86_64-apple-darwin'
      : process.arch === 'arm64' ? 'aarch64-unknown-linux-gnu' : 'x86_64-unknown-linux-gnu'

execFileSync(
  'cargo',
  ['build', '--release', '--manifest-path', join(root, 'vendor', 'pny-dive', 'Cargo.toml')],
  { stdio: 'inherit' },
)

const from = join(root, 'vendor', 'pny-dive', 'target', 'release', `pny-drive${exe}`)
const to = join(root, 'src-tauri', 'bin', `pny-drive-${triple}${exe}`)
mkdirSync(dirname(to), { recursive: true })
copyFileSync(from, to)
console.log(`PNYdive staged: ${to}`)
