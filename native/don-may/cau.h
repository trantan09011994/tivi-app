#include <unistd.h>
/// Mở phần chạy root. Trả về pid, hoặc -errno. *ra là đầu đọc kết quả.
int moGoc(const char *duong, char *const thamSo[], int *ra);
int choGoc(int pid);
