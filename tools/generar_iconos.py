#!/usr/bin/env python3
"""Dibuja los íconos de la app (perfil de suelo con un brote). Uso: python3 tools/generar_iconos.py"""
from pathlib import Path
from PIL import Image, ImageDraw

RAIZ = Path(__file__).resolve().parent.parent
CAPAS = [(0.30, '#3b2a1c'), (0.52, '#6b4527'), (0.74, '#a8743f'), (1.00, '#c9b49a')]


def icono(lado, margen):
    """margen: fracción libre alrededor (los íconos «maskable» necesitan más)."""
    img = Image.new('RGBA', (lado, lado), '#f6efe6')
    d = ImageDraw.Draw(img)
    x0 = y0 = int(lado * margen)
    x1 = y1 = lado - x0
    alto = y1 - y0
    cielo = y0 + int(alto * 0.34)
    # Capas del suelo (horizontes)
    arriba = cielo
    for hasta, color in CAPAS:
        abajo = cielo + int((y1 - cielo) * hasta)
        d.rectangle([x0, arriba, x1, abajo], fill=color)
        arriba = abajo
    # Brote
    cx = lado // 2
    tallo = max(2, lado // 40)
    d.rectangle([cx - tallo // 2, cielo - int(alto * 0.20), cx + tallo // 2, cielo], fill='#4d7a2a')
    h = int(alto * 0.12)
    d.ellipse([cx - int(h * 1.6), cielo - int(alto * 0.22), cx, cielo - int(alto * 0.22) + h], fill='#6fa33a')
    d.ellipse([cx, cielo - int(alto * 0.28), cx + int(h * 1.6), cielo - int(alto * 0.28) + h], fill='#6fa33a')
    # Raíz
    d.line([cx, cielo, cx, cielo + int(alto * 0.25)], fill='#e9dcc8', width=tallo)
    return img


def main():
    out = RAIZ / 'icons'
    out.mkdir(exist_ok=True)
    icono(192, 0.0).save(out / 'icon-192.png')
    icono(512, 0.0).save(out / 'icon-512.png')
    icono(512, 0.12).save(out / 'icon-maskable-512.png')
    print('Íconos generados en icons/')


if __name__ == '__main__':
    main()
