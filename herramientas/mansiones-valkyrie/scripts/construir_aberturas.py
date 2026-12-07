#!/usr/bin/env python3
"""
construir_aberturas.py - Comprueba las puertas y bordes abiertos de assets/geometria_losetas.json con
dónde ponen los autores sus fichas en los escenarios publicados (como construir_salidas.py de Descent).

Uso:
    python construir_aberturas.py <carpeta con escenarios> [--informe informe.md] [--minimo 2] [--aplicar]

<carpeta> puede tener paquetes .valkyrie o escenarios ya descomprimidos (cualquier carpeta con un
quest.ini, también las partes de un escenario en varias partes). Valkyrie Universalis los descarga en
referencias/descargas/MoM/escenarios.

Cómo se calcula: en cada escenario se colocan sus losetas de 2ª edición, con su giro, y se miran las
fichas que los autores ponen en las puertas (Exploración, Puerta, Pared y Obstrucción). Una ficha en
la unión de dos losetas está bien explicada si al menos una de las dos tiene ahí una abertura en los
datos. Cuenta fuentes, no escenarios: un paquete con cientos de escenarios generados (o el mismo en
dos idiomas) es una fuente. Las imágenes de las losetas no hacen falta: solo posiciones.

El informe dice:
  * cuántas fichas caen en una abertura de los datos;
  * qué hacen los autores con cada clase de puerta (a otra puerta, a una pared, al borde del mapa);
  * sitios del borde de una cara donde al menos --minimo fuentes ponen fichas de puerta y los datos no
    tienen abertura en ninguna de las losetas que se tocan (posible puerta que falta);
  * paredes de los datos frente a una puerta donde los autores solo ponen Exploración, sin ficha de
    Puerta ni de Pared, como hacen cuando hay puerta a los dos lados (posible puerta que falta);
  * puertas de los datos en las que nadie pone nada, en caras muy usadas (a mirar);
  * qué caras se usan más.

Con --aplicar, apunta en cada cara cuántas fuentes la usan ("uso", lo enseña mapa.py --info) y añade
las puertas que faltan según --minimo, marcadas "fuente": "corpus".
"""
import argparse
import json
import os
import re
import sys
import zipfile
from collections import Counter, OrderedDict, defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import mapa as M  # noqa: E402

FICHAS = {"TokenExplore": "explora"}
FICHAS.update({t: "puerta" for t in M.FICHAS_PUERTA})
FICHAS.update({t: "pared" for t in M.FICHAS_PARED})
FICHAS.update({t: "obstruccion" for t in M.FICHAS_OBSTRUCCION})
CASA = 0.45     # margen al comparar con un tramo de los datos
ANCHO = 0.52    # media anchura de una puerta nueva (las de los datos miden ~1,04)
IDIOMA = re.compile(r"[_-](en|es|fr|de|it|pt|pl|ru|br)$", re.I)


def lee_ini(texto):
    out, sec = OrderedDict(), None
    for line in texto.splitlines():
        line = line.strip().lstrip("﻿")
        m = re.match(r"^\[(.+)\]$", line)
        if m:
            sec = m.group(1)
            out.setdefault(sec, {})
        elif sec and "=" in line:
            k, v = line.split("=", 1)
            out[sec][k.strip()] = v.strip()
    return out


def _textos(ficheros):
    tx = {}
    for n, data in ficheros:
        if os.path.basename(n).lower().startswith("localization."):
            for line in data.decode("utf-8", "replace").splitlines()[1:]:
                if "," in line:
                    k, v = line.split(",", 1)
                    tx.setdefault(k.strip(), []).append(v)
    return tx


def escenarios(raiz, con_textos=False):
    """(fuente, id, {sección: claves}, {clave: [textos]} o None) por cada quest.ini, en paquetes .valkyrie o
    en carpetas. La fuente es el paquete o la carpeta de primer nivel, sin sufijo de idioma."""
    for base, dirs, files in os.walk(raiz):
        dirs.sort()
        for fn in sorted(files):
            if not fn.lower().endswith(".valkyrie"):
                continue
            try:
                z = zipfile.ZipFile(os.path.join(base, fn))
            except zipfile.BadZipFile:
                continue
            carpetas = defaultdict(list)
            for n in z.namelist():
                if n.lower().endswith((".ini", ".txt")):
                    carpetas[os.path.dirname(n)].append(n)
            fuente = IDIOMA.sub("", os.path.splitext(fn)[0])
            for d, nombres in carpetas.items():
                if not any(os.path.basename(n).lower() == "quest.ini" for n in nombres):
                    continue
                comps = OrderedDict()
                for n in nombres:
                    if n.lower().endswith(".ini"):
                        comps.update(lee_ini(z.read(n).decode("utf-8", "replace")))
                tx = _textos([(n, z.read(n)) for n in nombres]) if con_textos else None
                yield fuente, f"{os.path.splitext(fn)[0]}{'/' + d if d else ''}", comps, tx
        if any(f.lower() == "quest.ini" for f in files):
            comps, fich = OrderedDict(), []
            for fn in files:
                ruta = os.path.join(base, fn)
                if fn.lower().endswith(".ini"):
                    with open(ruta, encoding="utf-8", errors="replace") as fh:
                        comps.update(lee_ini(fh.read()))
                elif con_textos and fn.lower().endswith(".txt"):
                    with open(ruta, "rb") as fh:
                        fich.append((fn, fh.read()))
            rel = os.path.relpath(base, raiz)
            yield IDIOMA.sub("", rel.split(os.sep)[0]), rel, comps, (_textos(fich) if con_textos else None)


def flt(kv, k, d=0.0):
    v = kv.get(k)
    if v in (None, ""):
        return d
    try:
        return float(v)
    except ValueError:
        return None


def losetas(comps, geo, cat):
    out = []
    for nombre, kv in comps.items():
        if not nombre.startswith("Tile") or kv.get("customImage") or kv.get("side") not in geo:
            continue
        x, y, r = flt(kv, "xposition"), flt(kv, "yposition"), flt(kv, "rotation")
        if None not in (x, y, r):
            out.append(M.PlacedTile(nombre, kv["side"], x, y, int(r), geo, cat))
    return out


def fichas(comps, tipos=None, excepto=()):
    """[(nombre, tipo, (x, y))] de las fichas con posición; solo de esos tipos si se dan."""
    out = []
    for nombre, kv in comps.items():
        ty = kv.get("type", "")
        if not nombre.startswith("Token") or (tipos is not None and ty not in tipos) or ty in excepto:
            continue
        x, y = flt(kv, "xposition", None), flt(kv, "yposition", None)
        if x is not None and y is not None:
            out.append((nombre, ty, (x, y)))
    return out


def hueco(d):
    return round(d * 2) / 2       # agrupa por medio espacio de borde


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("carpeta")
    ap.add_argument("--informe", help="escribe el informe en este fichero .md")
    ap.add_argument("--minimo", type=int, default=2, help="fuentes distintas para proponer una puerta que falta")
    ap.add_argument("--aplicar", action="store_true", help="apunta el uso de cada cara y añade las puertas que faltan")
    ap.add_argument("--geo", default=M.GEO_PATH)
    a = ap.parse_args()

    geo = json.load(open(a.geo, encoding="utf-8"))
    cat = json.load(open(M.CAT_PATH, encoding="utf-8")) if os.path.exists(M.CAT_PATH) else {"tiles": {}}
    uso = defaultdict(set)
    explicadas = Counter()                                # (unión|suelta, True|False) → fichas
    sin_abertura = defaultdict(lambda: {"f": set(), "tipos": Counter(), "ej": []})
    trato = defaultdict(lambda: defaultdict(Counter))     # caso → fuente → fichas que hay
    solo_explora = defaultdict(set)                       # pared frente a puerta con solo Exploración
    vista = defaultdict(set)                              # (cara, lado, i) → fuentes con ficha en esa abertura
    n_esc = 0
    for fuente, esc, comps, _ in escenarios(a.carpeta):
        ts = losetas(comps, geo, cat)
        if not ts:
            continue
        n_esc += 1
        for t in ts:
            uso[t.side].add(fuente)
        fs = fichas(comps, FICHAS)
        for nombre, tipo, (x, y) in fs:
            inc = [(t, e) for t in ts for e in [M.edge_at(t, x, y)] if e]
            if not inc:
                continue
            ok = [M.opening_at(t, *e) is not None for t, e in inc]
            explicadas[("unión" if len(inc) > 1 else "suelta", any(ok))] += 1
            for t, (lado, d) in inc:
                for i, s in enumerate(t.g.get(lado, [])):
                    if s["frm"] - CASA <= d <= s["to"] + CASA:
                        vista[(t.side, lado, i)].add(fuente)
            if not any(ok) and FICHAS[tipo] != "pared":
                for t, (lado, d) in inc:
                    g = sin_abertura[(t.side, lado, hueco(d))]
                    g["f"].add(fuente)
                    g["tipos"][FICHAS[tipo]] += 1
                    if len(g["ej"]) < 3:
                        g["ej"].append(f"{esc}:{nombre}")
        if len(ts) < 2:
            continue
        for t, side, (mx, my), estado, otra, cerca in M.doors_status(ts, fs):
            if estado not in ("puerta", "pared", "fuera"):
                continue
            hay = "+".join(sorted({FICHAS[ty] for _, ty in cerca})) or "nada"
            trato[estado][fuente][hay] += 1
            if estado == "pared" and hay == "explora":
                lado, d = M.edge_at(otra, mx, my)
                solo_explora[(otra.side, lado, hueco(d))].add(fuente)

    fuentes = set().union(*uso.values()) if uso else set()
    L = ["# Aberturas de las losetas comparadas con los escenarios publicados", "",
         f"{n_esc} escenarios de {len(fuentes)} fuentes (un paquete, o el mismo en varios idiomas, es una fuente).", "",
         "## Fichas de puerta que caen en una abertura de los datos", ""]
    for donde in ("unión", "suelta"):
        si, no = explicadas[(donde, True)], explicadas[(donde, False)]
        if si + no:
            L.append(f"- En la {'unión de dos losetas' if donde == 'unión' else 'orilla de una loseta sola'}: "
                     f"{si} de {si + no} ({si / (si + no):.1%}).")
    nombres = {"puerta": "Puerta a puerta (o a borde abierto)", "pared": "Puerta que da a la pared de otra loseta",
               "fuera": "Puerta al borde del mapa"}
    L += ["", "## Qué hacen los autores en cada puerta", ""]
    for caso in ("puerta", "pared", "fuera"):
        porf = trato.get(caso, {})
        tot, mayor = Counter(), Counter()
        for c in porf.values():
            tot.update(c)
            mayor[c.most_common(1)[0][0]] += 1
        n = sum(tot.values())
        if not n:
            continue
        L.append(f"**{nombres[caso]}** ({n} puertas, {len(porf)} fuentes): " +
                 ", ".join(f"{k} {v / n:.0%}" for k, v in tot.most_common(4)) +
                 ". Lo más habitual en cada fuente: " + ", ".join(f"{k} en {v}" for k, v in mayor.most_common(3)) + ".")
        L.append("")
    falta = [(k, g) for k, g in sin_abertura.items() if len(g["f"]) >= a.minimo]
    L += [f"## Fichas de puerta donde ninguna loseta tiene abertura ({len(falta)} sitios con {a.minimo} fuentes o más)", ""]
    if falta:
        L += ["| Cara | Lado | Distancia | Fuentes | Fichas | Ejemplos |", "|---|---|---|---|---|---|"]
        for (cara, lado, d), g in sorted(falta, key=lambda z: -len(z[1]["f"])):
            L.append(f"| {cara} | {lado} | {d:g} | {len(g['f'])} | "
                     f"{', '.join(f'{k} {v}' for k, v in g['tipos'].most_common())} | {', '.join(g['ej'][:2])} |")
        L += ["", "Una ficha de Puerta donde no hay puerta suele ser un paso que abre el autor a propósito; una "
                  "Exploración, una puerta que falta en los datos o una ficha mal puesta. En la unión de dos losetas, "
                  "la puerta que falta es de una de las dos."]
    else:
        L.append("Ninguno.")
    sx = [(k, v) for k, v in solo_explora.items() if len(v) >= a.minimo]
    L += ["", f"## Paredes de los datos tratadas como puerta ({len(sx)} sitios con {a.minimo} fuentes o más)", ""]
    L += [f"- {c} {lado} {d:g}: {len(v)} fuentes ({', '.join(sorted(v)[:4])})"
          for (c, lado, d), v in sorted(sx, key=lambda z: -len(z[1]))] or ["Ninguna."]
    nadie = []
    for cara, g in sorted(geo.items()):
        if len(uso.get(cara, ())) < 8:
            continue
        for lado in M.SIDES:
            for i, s in enumerate(g.get(lado, [])):
                if s["kind"] == "door" and not vista.get((cara, lado, i)):
                    nadie.append(f"- {cara} {lado} {s['frm']:g}-{s['to']:g} (la cara sale en {len(uso[cara])} fuentes)")
    L += ["", f"## Puertas de los datos en las que nadie pone una ficha, en caras de 8 fuentes o más ({len(nadie)})", ""]
    L += nadie or ["Ninguna."]
    L += ["", "## Caras más usadas", "", ", ".join(f"{c} {len(v)}" for c, v in
                                                   sorted(uso.items(), key=lambda z: (-len(z[1]), z[0]))[:25]) + ".",
          "", f"Caras usadas en algún escenario: {sum(1 for c in geo if uso.get(c))} de {len(geo)}."]
    texto = "\n".join(L) + "\n"
    if a.informe:
        with open(a.informe, "w", encoding="utf-8") as fh:
            fh.write(texto)
        print(f"Informe en {a.informe}")
    else:
        print(texto)

    if a.aplicar:
        for cara, g in geo.items():
            g["uso"] = len(uso.get(cara, ()))
        for (cara, lado, d), g in falta:
            if g["tipos"].get("explora", 0) >= max(1, g["tipos"].get("puerta", 0)):
                geo[cara].setdefault(lado, []).append({"frm": round(max(0.0, d - ANCHO), 2), "to": round(d + ANCHO, 2),
                                                       "kind": "door", "fuente": "corpus"})
                geo[cara][lado].sort(key=lambda s: s["frm"])
        with open(a.geo, "w", encoding="utf-8") as fh:
            json.dump(geo, fh, ensure_ascii=False, indent=0)
        print(f"Datos actualizados: {a.geo}")


if __name__ == "__main__":
    main()
