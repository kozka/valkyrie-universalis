#!/usr/bin/env python3
"""
revisar_contenido.py - Comprueba assets/contenido_losetas.json (zonas y objetos dibujados en cada cara)
con dónde ponen los autores sus fichas, y con lo que escriben en ellas, en los escenarios publicados.

Uso:
    python revisar_contenido.py <carpeta con escenarios> [--informe informe.md] [--minimo 3]

Por cada cara de loseta de 2ª edición (las imágenes no hacen falta):
  * Orientación: qué parte de las Búsquedas cae junto a un objeto anotado y qué parte de las fichas y
    monstruos cae dentro de una zona, con los datos tal cual y girados 180° o en espejo. Si girados
    encajan mucho mejor, la anotación está girada.
  * Objetos sin anotar: sitios donde al menos --minimo fuentes ponen Búsquedas sin ningún objeto
    anotado cerca, con las palabras que más usan allí los autores.
Cuenta fuentes, no escenarios, como construir_aberturas.py, y cada fuente pesa lo mismo.

Con --aplicar, añade a assets/contenido_losetas.json los objetos sin anotar cuando las fichas de ese
sitio nombran, en al menos dos fuentes, un tipo de objeto del vocabulario (cuadro, ventana, cómoda,
mesa, fuente…), marcados "fuente": "corpus".
"""
import argparse
import json
import math
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import construir_aberturas as A  # noqa: E402
import losetas as LZ  # noqa: E402
import mapa as M  # noqa: E402

FUERA = set(LZ.EN_BORDE) | {"TokenInvestigators"}
VUELTAS = ("tal cual", "girada 180°", "espejo N-S", "espejo E-O")
STOP = set("""
that with this from have your they there their what when which will would could into them then than some were
been more only just like over very here make does each find take test pass fail also before after while about
again other another under until upon these those where whose itself something nothing anything everything
investigator investigators search clue clues item items room rooms token tokens place placed action actions
discard gain gains lose loses spend roll success successes damage horror monster monsters tile tiles space
spaces player players card cards event round phase turn number someone continue cancel close back done
para pero como esta este está estas estos todo toda todos todas sobre entre hasta desde donde cuando porque
puedes puede pueden tiene tienes tienen algo nada otra otro otras otros muy más mas cada parece hace hacia
investigador investigadora investigadores búsqueda busqueda pista pistas daño ficha fichas coloca colocar gana
ganas pierde pierdes tirada éxito éxito éxitos exito exitos acción accion habitación habitacion sala salas
encuentras encontrar resultado vuelve vuelves descarta realiza realizar mientras entonces aquí aqui allí alli
você voce isso pelo pela mais uma seus suas sobre está então aqui ainda quando onde investigadores
della dello degli delle sono questo questa come anche nella nelle alla dalla puoi hanno essere molto
dans pour avec vous sont cette elle mais plus tout votre leur leurs sous comme
nicht eine einen sich auch dass sind wird ihre diese dieser einem einer
""".split())


def palabras(texto):
    texto = re.sub(r"\{[^}]*\}|<[^>]*>|\\n", " ", texto.lower())
    out = set()
    for w in re.findall(r"[^\W\d_]+", texto):
        if len(w) >= 4 and w not in STOP:
            w = unicodedata.normalize("NFKD", w).encode("ascii", "ignore").decode() or w
            out.add(w[:-1] if w.endswith("s") and len(w) > 4 else w)
    return out


def palabras_datos(cont, g):
    corta = palabras((g or {}).get("desc", ""))
    larga = set()
    if cont:
        trozos = [cont.get("desc", ""), cont.get("desc_es", ""), " ".join(cont.get("roomTypes", []))]
        for s in cont.get("spaces", []):
            trozos += [s.get("label", ""), s.get("label_es", "")]
        for f in cont.get("features", []):
            trozos += [f.get("label", ""), f.get("label_es", ""), f.get("kind", "").replace("_", " ")]
        larga = palabras(" ".join(trozos))
    return corta, larga


EXTRA = {  # otras lenguas del corpus para los objetos que más se buscan
    "painting": "tableau tableaux quadro quadri dipinto obraz gemalde", "window": "fenetre finestra janela okno fenster",
    "dresser": "comoda commode cajon cajone cassettiera komoda szuflada", "table": "mesa tavolo stolik tisch",
    "fountain": "fountain fontaine fontana fonte", "cabinet": "armoire szafka szafa armadio", "mirror": "miroir specchio lustro",
    "bookcase": "estanteria libreria bibliotheque", "clock": "horloge orologio zegar", "fireplace": "cheminee camino kominek",
    "bed": "letto lozko", "chest": "baul cofre coffre baule kufer", "desk": "bureau scrivania biurko escritorio",
    "statue": "statua posag estatua", "well": "puits pozzo studnia", "boat": "bateau barca lodz", "counter": "comptoir bancone",
}


def vocabulario():
    """palabra normalizada → tipo de objeto: el nombre del tipo, luego EXTRA, luego los sinónimos de una
    palabra del vocabulario de contenido_losetas.json y por último las palabras de sus expresiones."""
    tipos = LZ.data()["vocabulario"].get("tipos", {})
    out = {}
    for kind in tipos:
        if "_" not in kind:
            for p in palabras(kind):
                out[p] = kind
    for kind, ws in EXTRA.items():
        for p in palabras(ws):
            out.setdefault(p, kind)
    for sueltas in (True, False):
        for kind, v in tipos.items():
            for w in v.get("en", []) + v.get("es", []):
                if sueltas == (" " not in w.strip()):
                    for p in palabras(w):
                        out.setdefault(p, kind)
    for raro in ("other", "papers", "water", "rubble", "rock", "bones"):   # demasiado genéricas
        for p in [k for k, v in out.items() if v == raro]:
            del out[p]
    return out


NO_DIBUJO = {"corpse", "body", "bones", "blood", "papers", "book", "note", "letter", "key"}  # suelen ser de la historia


def cerca(cont, p, margen=0.5):
    """¿Hay un objeto anotado en ese punto? Dentro de su caja (con margen) o a menos de 1 de su centro."""
    for f in cont.get("features", []):
        b = f.get("box")
        if b and b[0] - margen <= p[0] <= b[2] + margen and b[1] - margen <= p[1] <= b[3] + margen:
            return True
        if math.hypot(f["at"][0] - p[0], f["at"][1] - p[1]) <= 1.0:
            return True
    return False


def vuelta(p, W, H, k):
    u, v = p
    return [(u, v), (W - u, H - v), (u, H - v), (W - u, v)][k]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("carpeta")
    ap.add_argument("--informe")
    ap.add_argument("--minimo", type=int, default=3)
    ap.add_argument("--aplicar", action="store_true", help="añade los objetos sin anotar que se reconocen")
    a = ap.parse_args()
    geo, cat = M.load_geo()
    pts = defaultdict(list)          # cara → [(fuente, tipo, (u, v), palabras)]
    for fuente, esc, comps, tx in A.escenarios(a.carpeta, con_textos=True):
        ts = A.losetas(comps, geo, cat)
        if not ts:
            continue
        cosas = A.fichas(comps, excepto=FUERA)
        for n, kv in comps.items():
            if n.startswith("Spawn") and kv.get("xposition"):
                x, y = A.flt(kv, "xposition", None), A.flt(kv, "yposition", None)
                if x is not None and y is not None:
                    cosas.append((n, "Spawn", (x, y)))
        for n, ty, (x, y) in cosas:
            dentro = [t for t in ts if t.inside(x, y, 0.15)]
            if len(dentro) != 1 or not LZ.contenido(dentro[0].side):
                continue
            t = dentro[0]
            pal = set()
            for v in (tx or {}).get(f"{n}.text", []):
                pal |= palabras(v)
            pts[t.side].append((fuente, ty, t.world_to_local(x, y), pal))

    giradas, sin_objeto, zonas_mal, nuevos = [], [], [], []
    VOC = vocabulario()
    for cara, lst in sorted(pts.items()):
        fuentes = {f for f, *_ in lst}
        if len(fuentes) < a.minimo:
            continue
        cont, g = LZ.contenido(cara), geo.get(cara, {})
        W, H = g.get("w"), g.get("h")
        # un punto por fuente y sitio, y cada fuente pesa lo mismo (los paquetes generados repiten mucho)
        unicos = {(f, ty, round(p[0], 1), round(p[1], 1)): (f, ty, p, pal) for f, ty, p, pal in lst}
        lst = list(unicos.values())
        busq = [q for q in lst if q[1] == "TokenSearch"]

        def media(puntos, ok):
            porf = defaultdict(list)
            for f, ty, p, pal in puntos:
                porf[f].append(1 if ok(p) else 0)
            return sum(sum(v) / len(v) for v in porf.values()) / len(porf) if porf else 0.0
        tasas = []
        for k in range(4):
            zona = media(lst, lambda p: LZ.zona_en(cont, vuelta(p, W, H, k), 0.2))
            obj = media(busq, lambda p: cerca(cont, vuelta(p, W, H, k)))
            tasas.append((zona, obj))
        mejor = max(range(1, 4), key=lambda k: tasas[k][1] + tasas[k][0])
        if len({q[0] for q in busq}) >= a.minimo and tasas[mejor][1] >= tasas[0][1] + 0.25 and tasas[mejor][0] >= tasas[0][0] - 0.05:
            giradas.append(f"- {cara}: Búsquedas junto a un objeto {tasas[0][1]:.0%} tal cual y {tasas[mejor][1]:.0%} "
                           f"{VUELTAS[mejor]}; fichas dentro de una zona {tasas[0][0]:.0%} → {tasas[mejor][0]:.0%} "
                           f"({len(fuentes)} fuentes)")
        if tasas[0][0] < 0.8:
            zonas_mal.append(f"- {cara}: {tasas[0][0]:.0%} de {len(lst)} fichas dentro de una zona ({len(fuentes)} fuentes)")
        # Búsquedas lejos de cualquier objeto, agrupadas
        grupos = []
        for f, ty, p, pal in busq:
            if cerca(cont, p):
                continue
            for gr in grupos:
                if math.hypot(gr["p"][0] - p[0], gr["p"][1] - p[1]) < 0.9:
                    gr["f"].add(f)
                    gr["pal"].update(pal)
                    gr["porf"][f] |= pal
                    break
            else:
                grupos.append({"p": p, "f": {f}, "pal": Counter(pal), "porf": defaultdict(set, {f: set(pal)})})
        for gr in grupos:
            if len(gr["f"]) >= a.minimo:
                zona = LZ.zona_en(cont, gr["p"], 0.3)
                tipos = Counter()           # fuentes que nombran cada tipo de objeto en ese sitio
                for ws in gr["porf"].values():
                    tipos.update({VOC[w] for w in ws if w in VOC})
                kind, n = (tipos.most_common(1) or [(None, 0)])[0]
                nuevo = ""
                if kind and n >= 2 and 2 * n >= len(gr["f"]) and zona and kind not in NO_DIBUJO and not any(
                        f["kind"] == kind and math.hypot(f["at"][0] - gr["p"][0], f["at"][1] - gr["p"][1]) < 1.5
                        for f in cont.get("features", [])):
                    v = LZ.data()["vocabulario"]["tipos"].get(kind, {})
                    nuevos.append((cara, {"kind": kind, "label": (v.get("en") or [kind])[0],
                                          "label_es": (v.get("es") or [kind])[0], "space": zona["id"],
                                          "at": [round(gr["p"][0], 2), round(gr["p"][1], 2)], "fuente": "corpus"}))
                    nuevo = f" → se anota: {(v.get('es') or [kind])[0]}"
                sin_objeto.append(f"- {cara} en ({gr['p'][0]:.1f}, {gr['p'][1]:.1f})"
                                  f"{' [' + zona.get('label_es', zona.get('label', '')) + ']' if zona else ''}: "
                                  f"{len(gr['f'])} fuentes; dicen {', '.join(w for w, _ in gr['pal'].most_common(6)) or '—'}"
                                  f"{nuevo}")
    L = ["# Contenido de las losetas comparado con los escenarios publicados", "",
         f"Caras con fichas de al menos {a.minimo} fuentes: "
         f"{sum(1 for l in pts.values() if len({f for f, *_ in l}) >= a.minimo)} de {len(pts)} usadas.", "",
         f"## Anotaciones que encajan mejor giradas ({len(giradas)})", ""] + (giradas or ["Ninguna."])
    L += ["", f"## Caras con muchas fichas fuera de sus zonas ({len(zonas_mal)})", ""] + (zonas_mal or ["Ninguna."])
    L += ["", f"## Búsquedas de {a.minimo} fuentes o más sin objeto anotado cerca ({len(sin_objeto)})", "",
          "Coordenadas de la cara sin girar (x al este desde el borde oeste, y al sur desde el borde norte)."] + \
         (sin_objeto or ["Ninguna."])
    texto = "\n".join(L) + "\n"
    if a.informe:
        with open(a.informe, "w", encoding="utf-8") as fh:
            fh.write(texto)
        print(f"Informe en {a.informe}: {len(giradas)} giradas, {len(zonas_mal)} con zonas dudosas, "
              f"{len(sin_objeto)} búsquedas sin objeto ({len(nuevos)} reconocidas)")
    else:
        print(texto)
    if a.aplicar and nuevos:
        datos = LZ.data()
        for cara, f in nuevos:
            feats = datos["losetas"][cara].setdefault("features", [])
            f["id"] = f"f{1 + max([int(x['id'][1:]) for x in feats if str(x.get('id', ''))[1:].isdigit()] or [0])}"
            feats.append(f)
        with open(LZ.CONTENT_PATH, "w", encoding="utf-8") as fh:
            json.dump(datos, fh, ensure_ascii=False, separators=(",", ":"))
        print(f"Añadidos {len(nuevos)} objetos a {LZ.CONTENT_PATH}")


if __name__ == "__main__":
    main()
