#include "cau.h"
#include <spawn.h>
#include <sys/wait.h>
#include <TargetConditionals.h>
extern char **environ;
int posix_spawnattr_set_persona_np(const posix_spawnattr_t *, uid_t, uint32_t);
int posix_spawnattr_set_persona_uid_np(const posix_spawnattr_t *, uid_t);
int posix_spawnattr_set_persona_gid_np(const posix_spawnattr_t *, gid_t);
int moGoc(const char *duong, char *const thamSo[], int *ra) {
    int o[2]; if (pipe(o)) return -1;
    posix_spawnattr_t a; posix_spawnattr_init(&a);
#if !TARGET_OS_SIMULATOR
    posix_spawnattr_set_persona_np(&a, 99, 1); posix_spawnattr_set_persona_uid_np(&a, 0); posix_spawnattr_set_persona_gid_np(&a, 0);
#endif
    posix_spawn_file_actions_t f; posix_spawn_file_actions_init(&f);
    posix_spawn_file_actions_adddup2(&f, o[1], 1); posix_spawn_file_actions_addclose(&f, o[0]); posix_spawn_file_actions_addclose(&f, o[1]);
    pid_t p; int e = posix_spawn(&p, duong, &f, &a, thamSo, environ);
    posix_spawn_file_actions_destroy(&f); posix_spawnattr_destroy(&a); close(o[1]);
    if (e) { close(o[0]); return -e; }
    *ra = o[0]; return p;
}
int choGoc(int pid) { int s = 0; waitpid(pid, &s, 0); return WIFEXITED(s) ? WEXITSTATUS(s) : -1; }
