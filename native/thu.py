"""Thử batpcd thật trên máy build qua ntfy.sh bằng khóa dùng một lần. MAC thử không thuộc máy nào."""
import hashlib, hmac, json, os, subprocess, sys, tempfile, time, urllib.request
D, k = tempfile.mkdtemp(), os.urandom(32)
h = lambda key, s: hmac.new(key, s.encode(), hashlib.sha256)
ky = h(k, 'batpc1/ky').digest(); L, B = ('x' + h(k, 'batpc1/' + n).hexdigest()[:40] for n in ('lenh', 'bao'))
def goi(t, i, key=ky, ts=None):
    ts = ts or int(time.time()); return json.dumps({'v': 1, 't': t, 'id': i, 'ts': ts, 'x': '', 'sig': h(key, f'1|{t}|{i}|{ts}|').hexdigest()})
def net(u, d=None): return urllib.request.urlopen(urllib.request.Request('https://ntfy.sh/' + u, d and d.encode(), method='POST' if d else 'GET'), timeout=20).read().decode()
cfg = D + '/cau-hinh.json'
open(cfg, 'w').write(json.dumps({'v': 1, 'k': k.hex(), 'mac': '020000000001', 'on': True}))
p = subprocess.Popen([sys.argv[1], cfg]); time.sleep(6)
st = json.load(open(D + '/trang-thai.json')); print('trạng thái', {x: st[x] for x in ('up', 'say')}); assert st['up']
i1, i2, i3, i4 = (os.urandom(8).hex() for _ in range(4))
net(L, goi('ping', i1)); net(L, goi('wake', i2)); time.sleep(4); net(L, goi('wake', i2)); net(L, goi('wake', i3, os.urandom(32))); net(L, goi('wake', i4, ts=int(time.time()) - 400)); time.sleep(5)
r = [json.loads(json.loads(x)['message']) for x in net(B + '/json?poll=1&since=5m').splitlines() if json.loads(x)['event'] == 'message']
for m in r: assert m['sig'] == h(ky, f"1|{m['t']}|{m['id']}|{m['ts']}|{m['x']}").hexdigest()
print('báo lại', [(m['t'], m['x'], m['id'] in (i1, i2)) for m in r])
assert [m['id'] for m in r if m['t'] == 'pong'] == [i1]
w = [m for m in r if m['t'] in ('sent', 'err')]; assert len(w) == 2 and all(m['id'] == i2 for m in w), w
q = subprocess.Popen([sys.argv[1], cfg]); time.sleep(1); assert p.poll() is None and q.poll() is None  # bản thứ hai chỉ đứng chờ
q.kill(); os.remove(cfg); p.wait(8); print('xóa cấu hình: tự thoát. ĐẠT')
