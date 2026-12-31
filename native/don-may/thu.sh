#!/bin/bash
# Thử phần goc trên máy ảo: dọn rác trong một cây thư mục giả, tắt và bật lại tiến trình của máy ảo.
U=$1 G=$2 R=$3; L=0
g() { SIMCTL_CHILD_DON_GOC=$R SIMCTL_CHILD_DON_HAN=${HAN:-} xcrun simctl spawn "$U" "$G" "$@"; }
dat() { if eval "$2"; then echo "ĐẠT  $1"; else echo "HỎNG $1"; L=1; fi; }
rm -rf "$R"; D=$R/var/mobile/Containers/Data/Application
app() { mkdir -p "$D/$1/Library/Caches/con" "$D/$1/Library/Preferences" "$D/$1/Library/SplashBoard/Snapshots" "$D/$1/tmp" "$D/$1/Documents"
  plutil -create xml1 "$D/$1/.com.apple.mobile_container_manager.metadata.plist"; plutil -insert MCMMetadataIdentifier -string "$2" "$D/$1/.com.apple.mobile_container_manager.metadata.plist"
  mkfile -n 0 "$D/$1/x" 2>/dev/null; dd if=/dev/urandom of="$D/$1/Library/Caches/con/a" bs=1m count=3 2>/dev/null; echo t > "$D/$1/tmp/t"; echo s > "$D/$1/Library/SplashBoard/Snapshots/s"; echo quy > "$D/$1/Documents/quy"; echo p > "$D/$1/Library/Preferences/p.plist"; }
app A com.vidu.app; app B com.trantan.camera6s; app C com.opa334.TrollStore; app S com.apple.mobilesafari
mkdir -p "$R/ngoai"; echo giu > "$R/ngoai/giu"; ln -s "$R/ngoai" "$D/A/Library/Caches/link"
mkdir -p "$R/var/mobile/Library/Logs" "$R/var/log" "$R/var/mobile/Library/Caches/com.apple.LaunchServices-1" "$R/var/mobile/Library/Caches/rac" "$R/var/jb/var/cache/apt/archives" "$R/var/mobile/Library/Preferences" "$R/var/MobileAsset/AssetsV2/com_apple_MobileAsset_SoftwareUpdate/x.asset" "$R/var/MobileAsset/AssetsV2/com_apple_MobileAsset_Font/y.asset"
echo r > "$R/var/mobile/Library/Caches/rac/r"; echo d > "$R/var/jb/var/cache/apt/archives/a.deb"; echo m > "$R/var/log/moi.log"; echo c > "$R/var/log/cu.log"; touch -t 202001010000 "$R/var/log/cu.log"
for i in 1 2 3 4 5 6; do mkdir -p "$R/var/containers/Bundle/Application/$i/V$i.app"; plutil -create xml1 "$R/var/containers/Bundle/Application/$i/V$i.app/Info.plist"; plutil -insert CFBundleIdentifier -string com.vidu.app$i "$R/var/containers/Bundle/Application/$i/V$i.app/Info.plist"; done
for f in com.cu.dabo com.vidu.app1 com.apple.x com.trantan.y; do echo x > "$R/var/mobile/Library/Preferences/$f.plist"; done
echo "== quét"; g quet | tee "$R/quet.json"; echo
dat "bỏ qua Camera 6s và TrollStore" "! grep -qE 'camera6s|TrollStore' $R/quet.json"
dat "Safari để riêng" "python3 -c \"import json;d=json.load(open('$R/quet.json'))['muc'];assert [a['id'] for a in d['safari']]==['com.apple.mobilesafari'];assert [a['id'] for a in d['dem']]==['com.vidu.app'];assert d['sot'][0]['tep']==['com.cu.dabo.plist'],d['sot'];assert d['nhatky'][0]['so']==1;assert d['ota'][0]['so']==1\""
g don dem,tam,anhchup,hethong,nhatky,ota,sileo "" ; echo
dat "đã dọn" "[ ! -e $D/A/Library/Caches/con ] && [ ! -e $D/A/tmp/t ] && [ ! -e $R/var/log/cu.log ] && [ ! -e $R/var/jb/var/cache/apt/archives/a.deb ]"
dat "không đụng dữ liệu, link mềm, app được giữ" "[ -e $D/A/Documents/quy ] && [ -e $D/A/Library/Preferences/p.plist ] && [ -L $D/A/Library/Caches/link ] && [ -e $R/ngoai/giu ] && [ -e $D/B/Library/Caches/con/a ] && [ -e $D/C/tmp/t ] && [ -e $D/S/Library/Caches/con/a ] && [ -e $R/var/log/moi.log ] && [ -e $R/var/mobile/Library/Caches/com.apple.LaunchServices-1 ] && [ -e $R/var/MobileAsset/AssetsV2/com_apple_MobileAsset_Font/y.asset ]"
mkdir -p "$D/A/tmp"; echo moi > "$D/A/tmp/t"
g khoiphuc; echo
dat "khôi phục đủ, giữ bản mới" "[ -e $D/A/Library/Caches/con/a ] && [ -e $R/var/log/cu.log ] && [ \$(cat $D/A/tmp/t) = moi ]"
g xoahan; echo; dat "xóa hẳn chỗ chờ" "[ ! -e $R/var/mobile/Library/DonMay6s/Cho ]"
echo "== tiến trình"; g trangthai | tee "$R/tt.json"; echo
dat "hỏi được launchd" "grep -q '\"jb\":true' $R/tt.json"
dat "chưa tắt gì thì đếm là 0" "grep -q '\"tat\":\[\]' $R/tt.json"
X=$(python3 -c "import json;d=json.load(open('$R/tt.json'));print(' '.join([x for x in d['co'] if x not in d['tat']][:200]))"); N=$(echo $X | wc -w | tr -d ' '); echo "đang nạp trong danh sách: $N"
con() { python3 -c "import json,sys;d=json.loads(sys.stdin.read());t=set(d['tat']);print(sum(x in t for x in '$X'.split()),d['con'],len(d['choGiu']),len(d['daGiu']))"; }
HAN=15; g tat com.apple.mediaserverd com.apple.SpringBoard $X > "$R/t1.json"; read a b c d < <(con < "$R/t1.json"); echo "tắt $a/$N, còn $b giây, chờ giữ $c"
dat "tắt được phần lớn" "[ $a -ge $((N*9/10)) ] && [ $N -gt 10 ]"
dat "SpringBoard không bị tắt" "xcrun simctl spawn $U launchctl print system 2>/dev/null | grep -q com.apple.SpringBoard || xcrun simctl spawn $U launchctl list | grep -qi springboard"
sleep 40; read a b c d < <(g trangthai | con); echo "sau khi hết hạn: còn tắt $a, chờ giữ $c"
dat "không bấm Giữ thì tự bật lại" "[ $a -le $((N/10)) ] && [ $c = 0 ]"
g tat $X > /dev/null; g giu > /dev/null; sleep 25; read a b c d < <(g trangthai | con); echo "đã bấm Giữ: tắt $a, đã giữ $d"
dat "bấm Giữ thì vẫn tắt, không tự sống lại" "[ $a -ge $((N*9/10)) ] && [ $c = 0 ]"
g bat > "$R/t2.json"; read a b c d < <(con < "$R/t2.json"); echo "bật lại tất cả: còn tắt $a"; dat "bật lại tất cả" "[ $a -le $((N/10)) ] && [ $d = 0 ]"
echo "== đặt đúng mức"; A=$(echo $X | cut -d' ' -f1-40); B=$(echo $X | cut -d' ' -f1-15); na=$(echo $A | wc -w | tr -d ' '); nb=$(echo $B | wc -w | tr -d ' ')
ma() { python3 -c "import json,sys;print(json.load(sys.stdin)['ma'])"; }
g dat "0|Nhóm A" $A > /dev/null; g giu > "$R/m1.json"; read a b c d < <(con < "$R/m1.json"); echo "mức A: tắt $a/$na, giữ $d, mã $(ma < "$R/m1.json")"
dat "đặt mức và giữ" "[ $a = $na ] && [ $d = $na ] && [ $c = 0 ]"
HAN=15; g dat 2 $X > "$R/m2.json"; read a b c d < <(con < "$R/m2.json"); echo "lên mức cao: tắt $a/$N, chờ giữ $c, đã giữ $d"
dat "lên mức cao" "[ $a = $N ] && [ $d = $na ] && [ $c = $((N-na)) ]"
sleep 45; HAN=; g trangthai > "$R/m3.json"; read a b c d < <(con < "$R/m3.json"); echo "không giữ: còn tắt $a, đã giữ $d, mã $(ma < "$R/m3.json")"
dat "không giữ thì về đúng mức cũ" "[ $a = $na ] && [ $d = $na ] && [ $c = 0 ] && [ \"\$(ma < $R/m3.json)\" = '0|Nhóm A' ]"
g dat 0 $B > "$R/m4.json"; read a b c d < <(con < "$R/m4.json"); echo "xuống mức thấp: tắt $a/$nb, còn $b giây, đã giữ $d"
dat "xuống mức thấp tự bật phần dư, khỏi xác nhận" "[ $a = $nb ] && [ $b = 0 ] && [ $c = 0 ] && [ $d = $nb ]"
C=$(echo $X | cut -d' ' -f10-50); g dat 1 $C > /dev/null; g tra > "$R/m5.json"; read a b c d < <(con < "$R/m5.json"); echo "bấm trả về: tắt $a/$nb, đã giữ $d"
dat "bấm Trả về mức cũ" "[ $a = $nb ] && [ $c = 0 ] && [ $d = $nb ] && python3 -c \"import json;assert set(json.load(open('$R/m5.json'))['tat'])==set('$B'.split())\""
g dat -1 > "$R/m6.json"; read a b c d < <(con < "$R/m6.json"); dat "mức không tắt gì" "[ $a = 0 ] && [ $d = 0 ] && [ $c = 0 ]"
g nhatky | tail -30
exit $L
