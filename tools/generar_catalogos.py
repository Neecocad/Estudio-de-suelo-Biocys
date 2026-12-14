#!/usr/bin/env python3
"""Genera js/catalogos-datos.js (y la lista de calicatas del Apps Script) desde
datos/Informacion_de_UH_y_calicatas.xlsx.

Qué toma del Excel (las columnas se buscan por su título, no por su posición):
  - Hoja «Hoja1»: Nombre de la calicata, UH y Sector punto → listado de
    calicatas. Al elegir una calicata en la app, la UH y el sector se completan
    solos.
  - Hoja «Información general»: columna UH → lista completa de Unidades
    Homogéneas (la usa la ficha de raíces, que no va asociada a una calicata).

Las listas de cada parámetro (pendiente, erosión, drenaje, estructura…) son
cortas y viven en js/fichas.js, copiadas de las hojas «Parametros …» del mismo
Excel.

Uso:  pip install openpyxl
      python3 tools/generar_catalogos.py
"""
import json
import re
from pathlib import Path

import openpyxl

RAIZ = Path(__file__).resolve().parent.parent
EXCEL = RAIZ / 'datos' / 'Informacion_de_UH_y_calicatas.xlsx'
SALIDA = RAIZ / 'js' / 'catalogos-datos.js'
SCRIPT = RAIZ / 'apps-script' / 'Codigo.gs'


def norm(s):
    return re.sub(r'\s+', ' ', str(s or '')).strip().lower()


def columnas(ws, *titulos):
    """Índices (0-based) de las columnas cuyo título contiene cada texto."""
    cab = [norm(c.value) for c in ws[1]]
    out = []
    for t in titulos:
        idx = next((i for i, c in enumerate(cab) if norm(t) in c), None)
        if idx is None:
            raise SystemExit(f'No encontré la columna «{t}» en la hoja «{ws.title}». Títulos: {cab}')
        out.append(idx)
    return out


def texto(v):
    if isinstance(v, float) and v.is_integer():
        v = int(v)
    return str(v).strip() if v is not None else ''


def main():
    wb = openpyxl.load_workbook(EXCEL, data_only=True)

    ws = wb['Hoja1']
    i_uh, i_cal, i_sec = columnas(ws, 'UH', 'Nombre de la calicata', 'Sector')
    calicatas = []
    for fila in ws.iter_rows(min_row=2, values_only=True):
        uh, cal, sec = texto(fila[i_uh]), texto(fila[i_cal]), texto(fila[i_sec])
        if not uh.upper().startswith('UH') or not cal:
            continue  # fila Total o vacía
        calicatas.append({'codigo': cal, 'uh': uh, 'sector': sec.upper()})
    calicatas.sort(key=lambda c: int(c['codigo']) if c['codigo'].isdigit() else 9999)

    ws = wb['Información general']
    (i_uh,) = columnas(ws, 'UH')
    uhs = []
    for fila in ws.iter_rows(min_row=2, values_only=True):
        uh = texto(fila[i_uh])
        if uh.upper().startswith('UH') and uh not in uhs:
            uhs.append(uh)

    sectores = sorted({c['sector'] for c in calicatas if c['sector']})

    faltan = sorted({c['uh'] for c in calicatas} - set(uhs))
    if faltan:
        raise SystemExit(f'Calicatas con UH que no está en «Información general»: {faltan}')

    js = (
        '// GENERADO por tools/generar_catalogos.py desde datos/Informacion_de_UH_y_calicatas.xlsx.\n'
        '// No editar a mano: cambiar el Excel y volver a correr el script.\n'
        f'export const CALICATAS = {json.dumps(calicatas, ensure_ascii=False)};\n'
        f'export const UHS = {json.dumps(uhs, ensure_ascii=False)};\n'
        f'export const SECTORES = {json.dumps(sectores, ensure_ascii=False)};\n'
    )
    SALIDA.write_text(js, encoding='utf-8')
    print(f'{SALIDA.relative_to(RAIZ)}: {len(calicatas)} calicatas, {len(uhs)} UH, {len(sectores)} sectores')

    # La hoja «Avance» de la planilla parte con el listado de calicatas planificadas.
    if SCRIPT.exists():
        gs = SCRIPT.read_text(encoding='utf-8')
        bloque = ('// <CALICATAS> (generado por tools/generar_catalogos.py)\n'
                  'const CALICATAS = [\n' +
                  ''.join(f'  [{json.dumps(c["codigo"])}, {json.dumps(c["uh"])}, {json.dumps(c["sector"])}],\n' for c in calicatas) +
                  '];\n// </CALICATAS>')
        nuevo, n = re.subn(r'// <CALICATAS>.*?// </CALICATAS>', lambda m: bloque, gs, flags=re.S)
        if n:
            SCRIPT.write_text(nuevo, encoding='utf-8')
            print(f'{SCRIPT.relative_to(RAIZ)}: listado de calicatas actualizado')


if __name__ == '__main__':
    main()
