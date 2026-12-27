// Đưa máy chủ lên Cloudflare, đặt khóa riêng, rồi mở mã cài đặt trên PC để 6s quét. Khóa chỉ nằm trong rieng/ (không lên git) và trên Cloudflare.
import { spawnSync, spawn } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import QR from 'qrcode'
const D = import.meta.dirname, R = path.join(D, 'rieng'); fs.mkdirSync(R, { recursive: true })
const W = path.join(D, 'node_modules/wrangler/bin/wrangler.js')
const chay = (a, input) => { const r = spawnSync(process.execPath, [W, ...a], { cwd: D, encoding: 'utf8', input }); if (r.status) { console.error(r.stdout, r.stderr); process.exit(1) } return r.stdout }
const f = path.join(R, 'khoa.txt')
if (!fs.existsSync(f)) fs.writeFileSync(f, randomBytes(16).toString('hex'), { mode: 0o600 })
const K = fs.readFileSync(f, 'utf8').trim()
const m = chay(['deploy']).match(/https:\/\/([a-z0-9-]+\.[a-z0-9-]+\.workers\.dev)/)
if (!m) { console.error('Không thấy địa chỉ workers.dev'); process.exit(1) }
chay(['secret', 'put', 'KHOA'], K)
const svg = await QR.toString(`camera6s://noi?m=${m[1]}&k=${K}`, { type: 'svg', margin: 2 })
const t = path.join(R, 'ma-cai-dat.html')
fs.writeFileSync(t, `<!DOCTYPE html><meta charset="utf-8"><title>Mã cài đặt Camera 6s</title><body style="font:20px system-ui;text-align:center;padding:30px"><h1>Quét bằng Camera của iPhone 6s</h1><div style="width:420px;margin:auto">${svg}</div><p>Quét xong bấm "Đồng ý" trong app. Đừng chụp hay gửi mã này cho ai.</p>`)
console.log('Đã lên: ' + m[1])
if (process.argv.includes('--mo')) spawn('cmd', ['/c', 'start', '', t], { detached: true, stdio: 'ignore' }).unref()
