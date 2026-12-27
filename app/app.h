/* SPDX-License-Identifier: MPL-2.0 */
#pragma once
#include <stdint.h>
#include "plat.h"

#define APP_NAME "STAGE 37"
#define APP_BIG_FONT FONT_M                  /* a letra grande de sistema (20 KB) so servia a tela de abertura */
#define APP_SPLASH_RGB RGB(46, 230, 112)
#define APP_TAGLINE "8 timbres, layer, controlador"
#define APP_PALETTE 0u
#define APP_SPLASH                       /* a tela de abertura e nossa (app_splash, app.c) */
void app_splash(void);
#ifndef APP_VERSION
#define APP_VERSION "1.0"
#endif
#define APP_BLOCK 256u
#define APP_CANVAS_PX (240u * 92u)
#define APP_OVERLOAD                     /* o audio passou de 90 % do tempo: solta a nota mais fraca */
void app_overload(void);

enum { OBJ_SETTINGS, OBJ_PANEL, OBJ_PATCH, OBJ_NOBJ };   /* OBJ_PATCH: os sons editados pelo site (remoto.h) */
#define APP_STORE_MAP {0xFC000u, 0xDC000u, 0xDA000u}
#define APP_SYSEX
int app_sysex(const uint8_t *p, uint32_t n);

void app_init(void);
void app_render(int32_t *lr, uint32_t n, uint32_t master_q12);
void app_panic(void);
void app_ui_init(void);
void app_frame(void);
void app_input_only(void);
void app_say(const char *a, const char *b);
#ifdef PLAT_HOST
#define APP_HOST_EXPECT
int app_expect(const char *what, int *got);
#define APP_HOST_CMD
int app_host_cmd(const char *cmd, const char *a, const char *b, const char *c, const char *d);
#endif
