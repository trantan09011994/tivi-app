// Mở trang xem bằng Chrome thật, nối WebRTC tới app trên máy ảo, kiểm có hình chạy, đo mạng, đổi kiểu, rồi thử máy xem thứ hai.
import puppeteer from 'puppeteer-core'
import fs from 'fs'
const [url, chrome, ngoai] = process.argv.slice(2)
const b = await puppeteer.launch({ executablePath: chrome, headless: true, args: ['--autoplay-policy=no-user-gesture-required'] })
const kq = {}, cho = ms => new Promise(r => setTimeout(r, ms))
const p = await b.newPage(); await p.setViewport({ width: 430, height: 932, deviceScaleFactor: 2, isMobile: true, hasTouch: true })
p.on('console', m => console.log('trang:', m.text())); p.on('pageerror', e => { console.log('LỖI TRANG', e.message); kq.loiTrang = e.message })
await p.goto(url)
await p.waitForFunction(() => document.body.classList.contains('song') && document.getElementById('hinh').videoWidth > 0, { timeout: 60000 })
const so = () => p.evaluate(async () => { const o = { w: hinh.videoWidth, h: hinh.videoHeight, t: hinh.currentTime }; (await pc.getStats()).forEach(s => { if (s.type === 'inbound-rtp' && s.kind === 'video') { o.khung = s.framesDecoded; o.codec = s.codecId } if (s.type === 'codec' && /H264/.test(s.mimeType)) o.h264 = true; if (s.type === 'inbound-rtp' && s.kind === 'audio') o.goiTieng = s.packetsReceived }); return o })
await cho(3000); const a = await so(); await cho(8000); const c = await so()
kq.dau = a; kq.sau = c; kq.fps = (c.khung - a.khung) / 8
kq.may = await p.evaluate(() => ['pin', 'nong', 'mang', 'cohinh'].map(i => document.getElementById(i).textContent))
await p.screenshot({ path: 'out/xem-doc.png' })
await cho(12000); await p.click('#xemso'); await p.waitForFunction(() => /phút/.test(document.querySelector('#so textarea').value), { timeout: 15000 }).catch(() => {}); kq.tomTat = await p.$eval('#so textarea', e => e.value); await p.screenshot({ path: 'out/xem-so.png' }); await p.click('#dongso')
kq.csv = (await (await fetch(url.replace('/?', '/so-lieu.csv?'))).text()).trim().split('\n'); kq.manSang = kq.csv.at(-1).split(',')[10]; kq.csv = [kq.csv[0], ...kq.csv.slice(-3)]
// Điều khiển từ xa: đổi bằng bảng chọn, tối màn, tự canh
const chon = async (c, i) => { await p.$eval(`[data-c=${c}]`, e => e.click()); await cho(300); await p.evaluate(i => document.querySelectorAll('#chon button')[i].click(), i); await cho(1500); return p.$eval(`[data-c=${c}] b`, e => e.textContent) }
kq.dk = [await chon('khung', 2), await chon('mucGui', 2), await chon('pin', 2), await chon('khung', 0)]
const cao = () => p.evaluate(() => hinh.videoHeight), doiCam = async h => { await p.click('#camera'); await p.waitForFunction(h => hinh.videoHeight === h, { timeout: 15000 }, h).catch(() => {}); return cao() }
kq.camera = [await doiCam(720), await doiCam(1080)]
const chu = i => p.$eval('#' + i, e => e.textContent)
kq.manTruoc = await chu('manchu'); await p.click('#toi'); await cho(2500); kq.manSau = await chu('manchu')
kq.sac = await chu('sac'); kq.canh = await chu('canhchu')
await p.$eval('[data-c=pin]', e => e.click()); await cho(400); await p.screenshot({ path: 'out/xem-chon.png' }); await p.evaluate(() => document.getElementById('chon').click())
await p.screenshot({ path: 'out/xem-het.png', fullPage: true })
kq.do = await p.evaluate(async () => { let r; const g = kenh.send.bind(kenh); kenh.send = s => { r = s; g(s) }; await do_(); return r })
await p.click('.seg [data-k=nhanh]'); await cho(6000); kq.nhanh = await so(); kq.nhanhMay = await p.$eval('#cohinh', e => e.textContent)
await p.click('.seg [data-k=net]'); await cho(15000); kq.net = await so()
await p.setViewport({ width: 932, height: 430, deviceScaleFactor: 2, isMobile: true, hasTouch: true }); await cho(800); await p.screenshot({ path: 'out/xem-ngang.png' })
const p2 = await b.newPage(); await p2.goto(url)
await p2.waitForFunction(() => document.body.classList.contains('song'), { timeout: 20000 })
kq.mayCu = await p.$eval('#loi', e => e.textContent)
await p2.reload(); await p2.waitForFunction(() => document.body.classList.contains('song'), { timeout: 20000 }); kq.taiLai = true
kq.saiKhoa = (await fetch(url.replace(/k=.*/, 'k=sai'))).status
if (ngoai) { // đường từ ngoài, qua máy chủ bắt tay chạy ngay trên máy build
  const p3 = await b.newPage(); p3.on('pageerror', e => { kq.loiTrang = e.message })
  await p3.goto(ngoai); await p3.waitForFunction(() => document.body.classList.contains('song') && hinh.videoWidth > 0, { timeout: 40000 }).catch(async () => { kq.ngoaiLoi = await p3.$eval('#loi', e => e.textContent) })
  await cho(4000); kq.ngoai = await p3.evaluate(() => ({ noi: document.getElementById('noi').textContent, w: hinh.videoWidth, nhiet: document.getElementById('cohinh').textContent }))
  await p3.click('#xemso'); await cho(1500); kq.ngoaiBang = (await p3.$eval('#so textarea', e => e.value)).split('\n')[0]
}
// Mở lại app từ xa: app tự thoát, tiến trình canh phải mở lại, trang phải tự nối lại
{
  const p4 = await b.newPage(); await p4.goto(url); await p4.waitForFunction(() => document.body.classList.contains('song'), { timeout: 20000 }); await cho(2500)
  await p4.evaluate(() => { document.getElementById('molai').click(); document.querySelector('#chon button').click() }); await p4.waitForFunction(() => !document.body.classList.contains('song'), { timeout: 15000 }).catch(() => { kq.khongThoat = true })
  kq.moLaiChu = await p4.$eval('#loi', e => e.textContent); const t = Date.now()
  kq.moLai = await p4.waitForFunction(() => document.body.classList.contains('song'), { timeout: 90000 }).then(() => Math.round((Date.now() - t) / 1000) + ' giây', () => 'KHÔNG NỐI LẠI')
  await cho(3500); kq.sauMoLai = await p4.evaluate(() => ['canhchu', 'lucmo', 'solan'].map(i => document.getElementById(i).textContent))
}
fs.writeFileSync('out/thu.json', JSON.stringify(kq, null, 1)); console.log(JSON.stringify(kq, null, 1))
await b.close()
if (!(kq.fps > 4 && c.h264 && kq.nhanh.h === 540 && kq.net.h === 1080 && kq.manSang === '0' && kq.csv.length > 2 && kq.csv.at(-1).split(',')[25] === '3' && /phút/.test(kq.tomTat) && kq.dk.join() === '15 hình/giây,5 Mbps,70 đến 80%,30 hình/giây' && kq.manTruoc !== kq.manSau && kq.camera.join() === '720,1080' && /Đang canh/.test(kq.canh) && /giây/.test(kq.moLai) && !kq.khongThoat && kq.saiKhoa === 403 && !kq.loiTrang && (!ngoai || (!kq.ngoaiLoi && /phút/.test(kq.ngoaiBang))))) { console.log('CHƯA ĐẠT'); process.exit(1) }
