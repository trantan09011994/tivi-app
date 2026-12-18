import { createContext, useContext } from 'react';

// 4.5: app trong ngăn ứng dụng được giữ sống khi ẩn; `useAppActive()` = false lúc nó bị ẩn (để tạm dừng video, vòng vẽ…).
export const Active = createContext(true);
export const useAppActive = () => useContext(Active);
