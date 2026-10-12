"""DEV-05 synthetic color quadrants; generated once with Pillow 12.3.0, no user data.
Small outputs are checked in so ordinary CI needs no Pillow dependency.
"""
from pathlib import Path
from PIL import Image, ImageDraw
out = Path(__file__).resolve().parent.parent / 'tests/fixtures/source/images'
out.mkdir(parents=True, exist_ok=True)
image = Image.new('RGB', (120, 80))
draw = ImageDraw.Draw(image)
for box, color in [((0, 0, 59, 39), '#ff0000'), ((60, 0, 119, 39), '#00ff00'), ((0, 40, 59, 79), '#0000ff'), ((60, 40, 119, 79), '#ffff00')]:
    draw.rectangle(box, fill=color)
image.save(out / 'quadrants.png')
image.save(out / 'quadrants.webp', lossless=True)
for orientation in range(1, 9):
    exif = Image.Exif(); exif[274] = orientation
    image.save(out / f'orientation-{orientation}.jpg', quality=95, subsampling=0, exif=exif)
alpha = Image.new('RGBA', (120, 80), (0, 0, 0, 0))
ImageDraw.Draw(alpha).rectangle((30, 20, 89, 59), fill=(255, 0, 0, 128))
alpha.save(out / 'alpha.png')
alpha.save(out / 'alpha.webp', lossless=True)
image.save(out / 'animated.webp', save_all=True, append_images=[Image.new('RGB', image.size, 'blue')], duration=100, loop=0)
image.save(out / 'animated.png', save_all=True, append_images=[Image.new('RGB', image.size, 'blue')], duration=100, loop=0)
# RGB ICC interoperability and explicit unsupported color-space fixtures.
from PIL import ImageCms
profile = ImageCms.ImageCmsProfile(ImageCms.createProfile('sRGB')).tobytes()
image.save(out / 'srgb-profile.jpg', quality=95, subsampling=0, icc_profile=profile)
image.save(out / 'srgb-profile.webp', lossless=True, icc_profile=profile)
image.save(out / 'profile.png', icc_profile=profile)
image.convert('CMYK').save(out / 'cmyk.jpg')
