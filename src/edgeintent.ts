// 4.4.2: quyết định một cú chạm ở dải mép có phải là "vuốt mép để chuyển màn" hay không (tách riêng để thử bằng máy).
// Nhận khi ngón đi vào trong ≥ 12pt theo chiều ngang và ngang gấp đôi dọc. Đi dọc quá 10pt (đang cuộn) hoặc kéo ra phía
// ngoài thì bỏ hẳn cú chạm đó (`no` = true), dù sau đó có đi ngang cũng không nhận.
export type EdgeState = { no: boolean };
export function edgeIntent(st: EdgeState, dx: number, dy: number, sgn: 1 | -1): boolean {
  if (st.no) return false;
  const d = dx * sgn;
  if (d >= 12 && Math.abs(dx) > 2 * Math.abs(dy)) return true;
  if (Math.abs(dy) > 10 || d < -6) st.no = true;
  return false;
}
