// Chỗ hai máy tìm nhau khi ở ngoài nhà. Chỉ chuyển lời chào WebRTC, không thấy và không giữ hình.
import trang from '../../native/camera/web/xem.html'
import { DurableObject } from 'cloudflare:workers'

const bam = async s => new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))
const dungKhoa = async (a, b) => { const [x, y] = [await bam(a), await bam(b)]; let k = 0; for (let i = 0; i < 32; i++) k |= x[i] ^ y[i]; return k === 0 }

export default {
  async fetch(req, env) {
    const u = new URL(req.url)
    if (u.pathname === '/' && req.method === 'GET') return new Response(trang, { headers: {
      'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'x-robots-tag': 'noindex',
      'strict-transport-security': 'max-age=31536000',
      'content-security-policy': "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; media-src blob: mediastream:; connect-src 'self' data:; frame-ancestors 'none'; base-uri 'none'",
    } })
    if (u.pathname !== '/ws' || req.headers.get('upgrade') !== 'websocket') return new Response('Không có trang này', { status: 404 })
    const gt = req.headers.get('sec-websocket-protocol') || ''
    if (!env.KHOA || env.KHOA.length < 32 || !gt.startsWith('k.') || !(await dungKhoa(gt.slice(2), env.KHOA))) return new Response('Sai khóa', { status: 403 })
    return env.PHONG.get(env.PHONG.idFromName('nha')).fetch(req)
  },
}

export class Phong extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env)
    // Trả lời "ping" mà không cần thức dậy, để gói miễn phí không bị tính giờ chạy.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'))
  }

  async ice() {
    const coBan = [{ urls: ['stun:stun.cloudflare.com:3478'] }]
    if (!this.env.TURN_ID || !this.env.TURN_KHOA) return coBan
    try {
      const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${this.env.TURN_ID}/credentials/generate-ice-servers`, {
        method: 'POST', headers: { authorization: `Bearer ${this.env.TURN_KHOA}`, 'content-type': 'application/json' }, body: '{"ttl":43200}', signal: AbortSignal.timeout(4000) })
      const o = await r.json()
      return r.ok && Array.isArray(o.iceServers) ? o.iceServers : coBan
    } catch { return coBan }
  }

  async fetch(req) {
    const vai = new URL(req.url).searchParams.get('vai') === 'may' ? 'may' : 'xem'
    if (vai === 'may') for (const w of this.ctx.getWebSockets('may')) w.close(4000, 'may moi')
    else if (this.ctx.getWebSockets('xem').length >= 8) return new Response('Đông quá', { status: 429 })
    const [ngoai, trong] = Object.values(new WebSocketPair())
    const id = crypto.randomUUID()
    this.ctx.acceptWebSocket(trong, [vai, id])
    trong.serializeAttachment({ vai, id })
    if (vai === 'may') for (const w of this.ctx.getWebSockets('xem')) this.gui(w, { t: 'co' })
    else {
      const ice = await this.ice()
      this.gui(trong, { t: 'ice', ds: ice, co: this.may() !== undefined })
    }
    return new Response(null, { status: 101, webSocket: ngoai, headers: { 'sec-websocket-protocol': req.headers.get('sec-websocket-protocol') } })
  }

  may() { return this.ctx.getWebSockets('may').find(w => w.readyState === 1) }
  gui(w, o) { try { w.send(JSON.stringify(o)) } catch {} }

  async webSocketMessage(w, m) {
    if (typeof m !== 'string' || m.length > 100_000) return w.close(1009, 'dai qua')
    let o; try { o = JSON.parse(m) } catch { return }
    const { vai, id } = w.deserializeAttachment()
    if (vai === 'xem' && o.t === 'chao' && typeof o.sdp === 'string') {
      const may = this.may()
      if (!may) return this.gui(w, { t: 'vang' })
      this.gui(may, { t: 'chao', tu: id, sdp: o.sdp, ds: await this.ice() })
    } else if (vai === 'may' && o.t === 'tra' && typeof o.den === 'string') {
      for (const x of this.ctx.getWebSockets(o.den)) this.gui(x, { t: 'tra', sdp: typeof o.sdp === 'string' ? o.sdp : null })
    }
  }
  webSocketClose(w, ma) { try { w.close(ma === 1005 || ma === 1006 ? 1000 : ma) } catch {} }
  webSocketError() {}
}
