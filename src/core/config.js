const CFG = {
  arenaRadius: 50,
  recall: { time: 8 },
  camera: { dist: 4.4, height: 1.9, side: 0.85, sens: 0.0022 },
  // các mục player / attack / q / e / jump / r được lấy từ tướng đã chọn
};

// =====================================================================
//  DANH SÁCH TƯỚNG — thêm tướng mới: copy 1 khối, đổi model + tên animation + chỉ số
//  anim = null  -> dùng idle thay thế (khi model thiếu animation đó)
// =====================================================================
// =====================================================================
//  ÂM THANH — mỗi tướng khai báo sfx: { base, sounds: { key: [file,...] } }, phát ngẫu nhiên 1 file
// =====================================================================