/* SPDX-License-Identifier: GPL-3.0-only */
/* Stage 37 Remote: o site do tablet (docs/remote) fala com o firmware por SysEx, pela USB. Incluido no fim de app.c.
 *
 * Pedido:   F0 7D 53 37 seq op dados... F7        Resposta: F0 7D 53 37 seq (op | 40h) dados... F7
 * Avisos (sem pedido) saem com seq 0. O aparelho guarda um so SysEx por vez: o site manda um pedido, espera a resposta
 * e so entao manda o proximo; sem resposta, repete. Todo pedido pode ser repetido sem mudar o resultado.
 *   01 ola            -> versao do protocolo, pecas do motor (bit 0 orgao, 1 piano eletrico), "Stage 37 x.y"
 *   02 estado         -> o quadro de rm_state()
 *   03 pad            -> pad, tipo (127: vazio), icone, efeito, cor, tamanho editavel (2 x 7 bits), nome e descricao (nibbles, 0 no fim)
 *   04 (id valor)...  ajusta (P_* abaixo) -> 0
 *   05 cena           18 bytes (rm_scene) -> 0 feito, 1 invalida
 *   06 pad fabrica    -> pad, tipo, fabrica, os parametros do timbre em nibbles
 *   07 pad pos(2 x 7) nibbles...   muda parametros do timbre -> 0 feito, 1 recusado
 *   08 acao pad       0 guarda os ajustes do timbre principal; 1 volta os ajustes dele ao padrao; 2 guarda a edicao do
 *                     som; 3 volta o som ao do banco -> 0 feito, 1 nao deu
 * Enquanto o site fala (ultimo pedido ha menos de 4 s) saem sozinhos o estado, quando muda, e os medidores:
 *   44 medidor 1, medidor 2 (0..100), processador %, notas, falhas (0..127) */
#define RM_PROTO 1u
#define RM_KEEP 4000u
enum { P_MAIN, P_LAYER, P_LMAIN, P_LLAYER, P_REV, P_REV2, P_REL, P_ROOM, P_CURVE, P_FAST, P_MOCT, P_LOCT, P_TRANSP, P_MASTER,
       P_TONE = 16, P_FX = 24, P_OFF = 40 };
#define RM_NST 40u

#define PATCH_MAGIC 0x50435453u              /* "STCP" */
typedef struct {
    uint32_t magic, sig;                     /* sig: de que banco sao; com outro banco as edicoes nao servem */
    uint8_t has, rsv[3];
    uint8_t prm[NSLOT][PK_PRM_MAX];
} patch_t;
static patch_t pat PLAT_POOL;                /* (a RAM comum ja esta quase cheia na versao completa) */
static uint8_t pat_dirty;                    /* pads com som editado e ainda nao guardado */
static struct {
    uint8_t on, last[RM_NST];
    uint32_t at, st_at, mt_at;
    int pot;
} rm;

static void rm_boot(void)                    /* depois de pk_bank: as edicoes guardadas voltam para os timbres */
{
    uint32_t sig = pk_bank_sig();
    int s;
    if (plat_store_load(OBJ_PATCH, &pat, sizeof pat) != (int)sizeof pat || pat.magic != PATCH_MAGIC || pat.sig != sig)
        memset(&pat, 0, sizeof pat);
    pat.magic = PATCH_MAGIC;
    pat.sig = sig;
    for (s = 0; s < NSLOT; s++)
        if ((pat.has >> s & 1u) && pk_prm_set(s, 0, pat.prm[s], pk_prm_len(s)))
            pat.has &= (uint8_t)~(1u << s);
}
static void rm_send(uint32_t seq, uint32_t op, const uint8_t *d, uint32_t n)
{
    static uint8_t f[7u + 2u * PK_PRM_MAX + 16u] PLAT_POOL;
    uint32_t i;
    f[0] = 0xF0, f[1] = 0x7D, f[2] = 0x53, f[3] = 0x37, f[4] = (uint8_t)seq, f[5] = (uint8_t)(op | 0x40u);
    for (i = 0; i < n && i < sizeof f - 7u; i++)
        f[6u + i] = d[i] & 127u;
    f[6u + i] = 0xF7;
    plat_sysex_send(f, 7u + i);
}
static uint32_t rm_state(uint8_t *b)
{
    uint32_t n = 0, i;
    int pot = (int)plat_master() * 100 / 4092;
    b[n++] = set.main;
    b[n++] = set.layer == S_OFF ? 127 : set.layer;
    b[n++] = set.lmain, b[n++] = set.llayer, b[n++] = set.reverb, b[n++] = set.reverb2, b[n++] = set.release;
    b[n++] = set.rsize, b[n++] = set.curve, b[n++] = set.fast;
    b[n++] = (uint8_t)(set.moct + 2), b[n++] = (uint8_t)(set.loct + 2), b[n++] = (uint8_t)(set.transp + 12);
    b[n++] = master_ov < 0 ? 127 : (uint8_t)master_ov;          /* 127: quem manda e o botao MASTER */
    if (pot > 100) pot = 100;
    if (rm.pot - pot > 1 || pot - rm.pot > 1 || !pot || pot == 100) rm.pot = pot;     /* sem tremer */
    b[n++] = (uint8_t)rm.pot;
    b[n++] = set.has & 127, b[n++] = set.has >> 7;              /* timbres com ajustes guardados */
    b[n++] = pat.has & 127, b[n++] = pat.has >> 7;              /* com o som editado guardado */
    b[n++] = pat_dirty & 127, b[n++] = pat_dirty >> 7;          /* com o som editado e nao guardado */
    for (i = 0; i < NSLOT; i++) b[n++] = set.tone[i];
    for (i = 0; i < NSLOT; i++) b[n++] = set.fx[i];
    return n;
}
static void rm_layer(int v)                  /* v: o pad, ou 127 = sem camada */
{
    if (v == 127) {
        if (set.layer != S_OFF)
            choose(1, set.layer);
    } else if (v < NSLOT && v != set.layer) {
        choose(1, v);
    }
}
static void rm_param(uint32_t id, int v)
{
    int p = clamp(v, 0, 100);
    switch (id) {
    case P_MAIN: if (v < NSLOT) choose(0, v); break;
    case P_LAYER: rm_layer(v); break;
    case P_LMAIN: set.lmain = (uint8_t)p; break;
    case P_LLAYER: set.llayer = (uint8_t)p; break;
    case P_REV: set.reverb = (uint8_t)p; break;
    case P_REV2: set.reverb2 = (uint8_t)p; break;
    case P_REL: set.release = (uint8_t)p; break;
    case P_ROOM: set.rsize = (uint8_t)p; break;
    case P_CURVE: set.curve = (uint8_t)clamp(v, 0, 3); break;
    case P_FAST: set.fast = v != 0; break;
    case P_MOCT:
        set.moct = (int8_t)(clamp(v, 0, 4) - 2);
        ev_put(EV_MOCT, (uint32_t)(set.moct + 2));
        break;
    case P_LOCT:
        set.loct = (int8_t)(clamp(v, 0, 4) - 2);
        ev_put(EV_LOCT, (uint32_t)(set.loct + 2));
        break;
    case P_TRANSP: set.transp = (int8_t)(clamp(v, 0, 24) - 12); break;
    case P_MASTER:
        master_ref = (int)plat_master();
        master_ov = v > 100 ? -1 : v;
        return;                              /* nao se guarda */
    case P_OFF: ev_put(EV_OFF, 0); return;
    default:
        if (id >= P_TONE && id < P_TONE + NSLOT) set.tone[id - P_TONE] = (uint8_t)p;
        else if (id >= P_FX && id < P_FX + NSLOT) set.fx[id - P_FX] = (uint8_t)p;
        else return;
    }
    changed();
}
/* main layer vol1 vol2 rev1 rev2 release sala toque leslie oit1 oit2 tom cutoff1 cutoff2 efeito1 efeito2 master (127: nao mexe) */
static int rm_scene(const uint8_t *q)
{
    int m = q[0], l = q[1];
    if (m >= NSLOT || !pk_slot(m) || (l != 127 && (l >= NSLOT || !pk_slot(l) || l == m)))
        return 1;
    if (set.layer != S_OFF && set.layer != l)
        rm_layer(127);
    if (set.main != m && set.layer == m)
        rm_layer(127);
    choose(0, m);
    rm_layer(l);
    rm_param(P_LMAIN, q[2]), rm_param(P_LLAYER, q[3]), rm_param(P_REV, q[4]), rm_param(P_REV2, q[5]);
    rm_param(P_REL, q[6]), rm_param(P_ROOM, q[7]), rm_param(P_CURVE, q[8]), rm_param(P_FAST, q[9]);
    rm_param(P_MOCT, q[10]), rm_param(P_LOCT, q[11]), rm_param(P_TRANSP, q[12]);
    rm_param(P_TONE + (uint32_t)m, q[13]), rm_param(P_FX + (uint32_t)m, q[15]);
    if (l != 127)
        rm_param(P_TONE + (uint32_t)l, q[14]), rm_param(P_FX + (uint32_t)l, q[16]);
    if (q[17] <= 100)
        rm_param(P_MASTER, q[17]);
    return set.main != m || (l == 127 ? set.layer != S_OFF : set.layer != l);
}
static int rm_action(uint32_t a, int s)
{
    if (a == 0) {
        save_timbre();
        return 0;
    }
    if (a == 1) {
        reset_timbre();
        return 0;
    }
    if (s >= NSLOT || !pk_prm_len(s))
        return 1;
    if (a == 2) {
        memcpy(pat.prm[s], pk_prm(s, 0), pk_prm_len(s));
        pat.has |= (uint8_t)(1u << s);
    } else if (a == 3) {
        pk_prm_set(s, 0, pk_prm(s, 1), pk_prm_len(s));
        ev_put(EV_PRM, (uint32_t)s);
        if (!(pat.has >> s & 1u)) {          /* nada guardado: nao gasta a memoria */
            pat_dirty &= (uint8_t)~(1u << s);
            return 0;
        }
        pat.has &= (uint8_t)~(1u << s);
    } else {
        return 1;
    }
    if (plat_store_save(OBJ_PATCH, &pat, sizeof pat) != 0) {
        app_say("N\xC3O SALVOU", "");
        return 1;
    }
    pat_dirty &= (uint8_t)~(1u << s);
    app_say("SOM", a == 2 ? "EDI\xC7\xC3O SALVA" : "ORIGINAL");
    return 0;
}
int app_sysex(const uint8_t *p, uint32_t n)
{
    static uint8_t b[2u * PK_PRM_MAX + 16u] PLAT_POOL;
    uint32_t seq, op, i, k = 0;
    if (n < 5u || p[0] != 0x7Du || p[1] != 0x53u || p[2] != 0x37u)
        return 0;
    seq = p[3], op = p[4];
    p += 5, n -= 5u;
    rm.on = 1;
    rm.at = plat_ms();
    b[0] = 1;
    switch (op) {
    case 1:
        b[k++] = RM_PROTO;
        b[k++] = (uint8_t)pk_parts_built();
        for (i = 0; ("Stage 37 " APP_VERSION)[i]; i++)
            b[k++] = (uint8_t)("Stage 37 " APP_VERSION)[i];
        break;
    case 2:
        k = rm_state(b);
        break;
    case 3: {
        const pkb_slot *S = n ? pk_slot(p[0]) : 0;
        b[k++] = n ? p[0] : 0;
        b[k++] = S ? S->type : 127;
        if (S) {
            uint32_t len = pk_prm_len(p[0]);
            b[k++] = S->icon, b[k++] = S->fx, b[k++] = S->cor, b[k++] = len & 127u, b[k++] = (uint8_t)(len >> 7);
            for (i = 0; i < 12u && S->name[i]; i++)
                b[k++] = (uint8_t)S->name[i] >> 4, b[k++] = (uint8_t)S->name[i] & 15u;
            b[k++] = 0, b[k++] = 0;
            for (i = 0; i < 24u && S->sub[i]; i++)
                b[k++] = (uint8_t)S->sub[i] >> 4, b[k++] = (uint8_t)S->sub[i] & 15u;
        }
        break;
    }
    case 4:
        for (i = 0; i + 1u < n; i += 2u)
            rm_param(p[i], p[i + 1u]);
        ui.head = ui.cards = ui.knobs = 1;
        b[0] = 0, k = 1;
        break;
    case 5:
        b[0] = n >= 18u ? (uint8_t)rm_scene(p) : 1, k = 1;
        ui.head = ui.cards = ui.knobs = 1;
        break;
    case 6: {
        const uint8_t *q = n >= 2u ? pk_prm(p[0], p[1]) : 0;
        b[k++] = n ? p[0] : 0;
        b[k++] = q ? pk_slot(p[0])->type : 127;
        b[k++] = n >= 2u ? p[1] : 0;
        for (i = 0; q && i < pk_prm_len(p[0]); i++)
            b[k++] = q[i] >> 4, b[k++] = q[i] & 15u;
        break;
    }
    case 7:
        k = 1;
        if (n >= 5u && n - 3u <= 2u * PK_PRM_MAX) {
            uint32_t m = (n - 3u) / 2u;
            for (i = 0; i < m; i++)
                b[8u + i] = (uint8_t)((p[3u + 2u * i] & 15u) << 4 | (p[4u + 2u * i] & 15u));
            b[0] = (uint8_t)(pk_prm_set(p[0], (uint32_t)p[1] | (uint32_t)p[2] << 7, b + 8, m) != 0);
            if (!b[0]) {
                pat_dirty |= (uint8_t)(1u << p[0]);
                ev_put(EV_PRM, p[0]);
            }
        }
        break;
    case 8:
        b[0] = n >= 2u ? (uint8_t)rm_action(p[0], p[1]) : 1, k = 1;
        break;
    default:
        k = 1;
    }
    rm_send(seq, op, b, k);
    return 1;
}
static void rm_frame(void)                   /* a cada quadro da tela */
{
    uint32_t now = plat_ms(), n;
    uint8_t b[RM_NST];
    int d;
    if (master_ov >= 0) {                    /* girar o botao MASTER devolve o volume a ele */
        d = (int)plat_master() - master_ref;
        if (d > 80 || d < -80)
            master_ov = -1;
    }
    if (!rm.on)
        return;
    if (now - rm.at > RM_KEEP) {
        rm.on = 0;
        return;
    }
    if (now - rm.st_at >= 40u) {
        n = rm_state(b);
        if (memcmp(b, rm.last, n)) {
            memcpy(rm.last, b, n);
            rm.st_at = now;
            rm_send(0, 2, b, n);
        }
    }
    if (now - rm.mt_at >= 100u) {
        uint32_t x = plat_xruns(), c = plat_cpu_pct();
        rm.mt_at = now;
        b[0] = (uint8_t)quant(pk_meter(0), 100);
        b[1] = set.layer == S_OFF ? 0 : (uint8_t)quant(pk_meter(1), 100);
        b[2] = c > 127u ? 127 : (uint8_t)c;
        b[3] = (uint8_t)pk_voices();
        b[4] = x > 127u ? 127 : (uint8_t)x;
        rm_send(0, 4 + 0x40u, b, 5);         /* 44h */
    }
}
#ifdef PLAT_HOST
int app_host_cmd(const char *cmd, const char *a, const char *b, const char *c, const char *d)    /* sysex 7D5337...: o que vem entre F0 e F7 */
{
    static uint8_t f[640];
    uint32_t n = 0;
    (void)b, (void)c, (void)d;
    if (strcmp(cmd, "sysex"))
        return 0;
    for (; a[0] && a[1] && n < sizeof f; a += 2) {
        char t[3] = {a[0], a[1], 0};
        f[n++] = (uint8_t)strtoul(t, 0, 16);
    }
    if (!app_sysex(f, n))
        printf("sysex: recusado\n");
    return 1;
}
#endif
