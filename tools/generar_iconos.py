#!/usr/bin/env python3
"""Genera los íconos de la app a partir del logo de Biocys (datos/logo-biocys.jpg).

Uso: python3 tools/generar_iconos.py  (necesita Pillow)
Para cambiar el logo: reemplazar datos/logo-biocys.jpg y volver a correr esto.
"""
from pathlib import Path
from PIL import Image, ImageChops

RAIZ = Path(__file__).resolve().parent.parent
LOGO = RAIZ / 'datos' / 'logo-biocys.jpg'


def recortar(img):
    """Quita el margen blanco que rodea al dibujo."""
    fondo = Image.new('RGB', img.size, (255, 255, 255))
    dif = ImageChops.difference(img, fondo).convert('L').point(lambda v: 255 if v > 40 else 0)
    return img.crop(dif.getbbox())


def icono(logo, lado, margen):
    """margen: fracción libre a cada lado (los íconos «maskable» necesitan más,
    porque Android los recorta en círculo o en gota)."""
    img = Image.new('RGB', (lado, lado), (255, 255, 255))
    util = int(lado * (1 - 2 * margen))
    copia = logo.copy()
    copia.thumbnail((util, util), Image.LANCZOS)
    img.paste(copia, ((lado - copia.width) // 2, (lado - copia.height) // 2))
    return img


def main():
    logo = recortar(Image.open(LOGO).convert('RGB'))
    out = RAIZ / 'icons'
    out.mkdir(exist_ok=True)
    icono(logo, 192, 0.05).save(out / 'icon-192.png', optimize=True)
    icono(logo, 512, 0.06).save(out / 'icon-512.png', optimize=True)
    icono(logo, 512, 0.17).save(out / 'icon-maskable-512.png', optimize=True)
    print('Íconos generados en icons/')


if __name__ == '__main__':
    main()
