// Chạy: npx wrangler dev --port 8799 --var KHOA:<32 ký tự>, rồi: node thu.mjs <khóa>. Máy quay giả bằng canvas, trang xem là trang thật.
import puppeteer from 'puppeteer-core'
const K = process.argv[2], M = 'localhost:8799', cho = ms => new Promise(r => setTimeout(r, ms)), kq = {}
const b = await puppeteer.launch({ executablePath: process.env.CHROME, headless: true, args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] })
const x = await b.newPage(); x.on('pageerror', e => { kq.loi = e.message }); x.on('console', m => console.log('xem:', m.text()))
await x.setViewport({ width: 1200, height: 900 })
await x.goto(`http://${M}/#k=${K}`); await cho(2500)
kq.chuaCo = await x.$eval('#loi', e => e.textContent)
const c = await b.newPage(); await c.goto(`http://${M}/khong-co`)
await c.evaluate((M, K) => {
  const v = document.createElement('canvas'); v.width = 640; v.height = 360; const g = v.getContext('2d'); let i = 0
  setInterval(() => { g.fillStyle = `hsl(${i++ * 5},80%,50%)`; g.fillRect(0, 0, 640, 360) }, 50)
  const w = new WebSocket(`ws://${M}/ws?vai=may`, ['k.' + K]); window.w = w; window.nhan = []
  w.onmessage = async e => {
    if (e.data === 'pong') { window.pong = true; return }
    const o = JSON.parse(e.data); if (o.t !== 'chao') return
    const p = new RTCPeerConnection({ iceServers: o.ds }); window.p = p; window.ds = o.ds
    p.ondatachannel = d => { window.k = d.channel; d.channel.onmessage = m => { const n = JSON.parse(m.data); nhan.push(n); if (n.a === 'tomtat') d.channel.send(JSON.stringify({ t: 'tomtat', chu: 'BANG THU' })) }
      d.channel.onopen = () => d.channel.send(JSON.stringify({ t: 'may', pin: 80, sac: true, nong: 'Mát', nhiet: 29.4, mang: 'Tốt', kieu: 'net', truoc: false, den: false, tieng: true, hinh: '720p', cpu: 24, ram: 33, that: 30, caoThat: 720, mbps: 2.4, phut: 3 })) }
    v.captureStream(20).getTracks().forEach(t => p.addTrack(t)); await p.setRemoteDescription({ type: 'offer', sdp: o.sdp }); await p.setLocalDescription(await p.createAnswer())
    setTimeout(() => w.send(JSON.stringify({ t: 'tra', den: o.tu, sdp: p.localDescription.sdp })), 1500)
  }
}, M, K)
await x.bringToFront()
await x.waitForFunction(() => document.body.classList.contains('song') && hinh.videoWidth > 0, { timeout: 30000 }); await cho(2500)
kq.noi = await x.$eval('#noi', e => e.textContent); kq.nhiet = await x.$eval('#nhiet', e => e.textContent); kq.wsDong = await x.evaluate(() => ws === null)
await x.click('#xemso'); await cho(500); kq.bang = await x.$eval('#so textarea', e => e.value); kq.taiAn = await x.$eval('#tai', e => getComputedStyle(e).display)
kq.ice = await c.evaluate(() => ds.length); await c.evaluate(() => w.send('ping')); await cho(500); kq.pong = await c.evaluate(() => window.pong === true)
kq.saiKhoa = await c.evaluate(M => new Promise(r => { const w = new WebSocket(`ws://${M}/ws?vai=xem`, ['k.sai']); w.onopen = () => r('LỌT'); w.onerror = () => r('chặn') }), M)
await c.evaluate(() => p.close()); await cho(9000); kq.noiLai = await x.evaluate(() => document.body.classList.contains('song'))
console.log(JSON.stringify(kq, null, 1)); await b.close()
process.exit(!kq.loi && kq.pong && kq.saiKhoa === 'chặn' && kq.bang === 'BANG THU' && kq.noiLai && kq.wsDong ? 0 : 1)
