// TỰ SINH từ E:\5 Github\tiendo\ma_loi.json bằng gen_ma_loi.py: đừng sửa tay. Bảng mã lỗi dùng chung với app PC.
export type NhomLoi = { ma: string; ten: string; icon: string; pham: 'ca' | 'doan'; chi: { ma: string; ten: string }[] };
export const MA_LOI: NhomLoi[] = [
 {
  "ma": "XUYEN",
  "ten": "Xuyên",
  "icon": "🧱",
  "pham": "ca",
  "chi": [
   {
    "ma": "XUYEN.DAT",
    "ten": "Qua đất"
   },
   {
    "ma": "XUYEN.CO",
    "ten": "Qua cỏ, cây"
   },
   {
    "ma": "XUYEN.NUOC",
    "ten": "Qua nước, tuyết"
   },
   {
    "ma": "XUYEN.CON",
    "ten": "Qua con khác"
   },
   {
    "ma": "XUYEN.TAY",
    "ten": "Tay, miệng xuyên vật"
   }
  ]
 },
 {
  "ma": "NHAY",
  "ten": "Nháy",
  "icon": "〰️",
  "pham": "ca",
  "chi": [
   {
    "ma": "NHAY.VIEN",
    "ten": "Viền nhấp nháy"
   },
   {
    "ma": "NHAY.LONG",
    "ten": "Lông, cỏ rung"
   },
   {
    "ma": "NHAY.CHU",
    "ten": "Chữ, bảng nháy"
   },
   {
    "ma": "NHAY.CHOP",
    "ten": "Chớp ở chỗ cắt"
   },
   {
    "ma": "NHAY.BONG",
    "ten": "Bóng nháy"
   }
  ]
 },
 {
  "ma": "DANG",
  "ten": "Méo dáng",
  "icon": "🫠",
  "pham": "doan",
  "chi": [
   {
    "ma": "DANG.CHAN",
    "ten": "Chân gập sai"
   },
   {
    "ma": "DANG.MAT",
    "ten": "Mặt méo"
   },
   {
    "ma": "DANG.MIENG",
    "ten": "Miệng, hàm sai"
   },
   {
    "ma": "DANG.TAI",
    "ten": "Tai, đuôi sai"
   },
   {
    "ma": "DANG.THAN",
    "ten": "Thân gập, tư thế lạ"
   }
  ]
 },
 {
  "ma": "DONG",
  "ten": "Đi sai",
  "icon": "🦶",
  "pham": "doan",
  "chi": [
   {
    "ma": "DONG.TRUOT",
    "ten": "Trượt chân"
   },
   {
    "ma": "DONG.LUNG",
    "ten": "Lơ lửng"
   },
   {
    "ma": "DONG.GIAT",
    "ten": "Giật, khựng"
   },
   {
    "ma": "DONG.CHO",
    "ten": "Chờ thừa"
   },
   {
    "ma": "DONG.HUONG",
    "ten": "Sai hướng, sai nhìn"
   },
   {
    "ma": "DONG.NHIP",
    "ten": "Quá nhanh, quá chậm"
   }
  ]
 },
 {
  "ma": "MAU",
  "ten": "Màu, sáng",
  "icon": "🎨",
  "pham": "ca",
  "chi": [
   {
    "ma": "MAU.MAU",
    "ten": "Sai màu mẫu"
   },
   {
    "ma": "MAU.TOI",
    "ten": "Tối quá"
   },
   {
    "ma": "MAU.CHOI",
    "ten": "Sáng chói"
   },
   {
    "ma": "MAU.LECH",
    "ten": "Lệch màu 2 đoạn"
   },
   {
    "ma": "MAU.PHANG",
    "ten": "Phẳng, thiếu sâu"
   }
  ]
 },
 {
  "ma": "MAY",
  "ten": "Góc máy",
  "icon": "🎥",
  "pham": "doan",
  "chi": [
   {
    "ma": "MAY.CHE",
    "ten": "Bị che"
   },
   {
    "ma": "MAY.CAT",
    "ten": "Cắt mất đầu"
   },
   {
    "ma": "MAY.NHO",
    "ten": "Quá nhỏ, quá xa"
   },
   {
    "ma": "MAY.MO",
    "ten": "Mờ, không nét"
   },
   {
    "ma": "MAY.GIAT",
    "ten": "Máy giật, cắt gắt"
   }
  ]
 },
 {
  "ma": "DEM",
  "ten": "Thừa, thiếu",
  "icon": "🔢",
  "pham": "ca",
  "chi": [
   {
    "ma": "DEM.THEM",
    "ten": "Tự hiện thêm"
   },
   {
    "ma": "DEM.MAT",
    "ten": "Tự mất"
   },
   {
    "ma": "DEM.SO",
    "ten": "Sai số con"
   },
   {
    "ma": "DEM.CHO",
    "ten": "Đổi chỗ"
   }
  ]
 },
 {
  "ma": "KHAC",
  "ten": "Khác",
  "icon": "✎",
  "pham": "doan",
  "chi": []
 }
];
