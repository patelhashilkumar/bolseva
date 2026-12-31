# The pictures behind the page

Made with [Blender](https://www.blender.org) 4.5 as a Python package, so no window is needed. Everything is built by the script: no models, photos or AI pictures were used. An NVIDIA card is expected; change `OPTIX` in `kit.py` for another one.

```bash
python3.11 -m venv venv
venv/bin/pip install bpy==4.5.18 pillow
venv/bin/python salon.py layers=room,b0,b1,b2,b3,b4,b5,b6
venv/bin/python salon.py tall=1 layers=room,b0,b1,b2,b3,b4,b5,b6
venv/bin/python encode.py salon ../../public/scene 84 room b0 b1 b2 b3 b4 b5 b6
venv/bin/python encode.py salon-tall ../../public/scene 84 room b0 b1 b2 b3 b4 b5 b6
```

The results land in `out/`. The last script saves them as WebP in the page's `scene/` folder. It also prints one scale for each layer, which goes into the page's code. Add `k=0.4 spp=24` for a quick draft.
