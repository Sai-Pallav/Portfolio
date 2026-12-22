"""Prepare a transparent About portrait locally with rembg."""

import argparse
from io import BytesIO
from pathlib import Path


IMAGES = Path(__file__).resolve().parents[1] / "public" / "images"


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, default=IMAGES / "portrait-source.png")
    parser.add_argument("--output", type=Path, default=IMAGES / "portrait-transparent.png")
    parser.add_argument("--webp", action="store_true", help="Also generate a lossless WebP if smaller.")
    args = parser.parse_args()

    source = args.source.resolve()
    output = args.output.resolve()
    webp = output.with_suffix(".webp")
    if not source.is_file():
        parser.error(f"Source portrait does not exist: {source}")
    if output.suffix.lower() != ".png":
        parser.error("Output must have a .png extension.")
    if source == output or (args.webp and source == webp.resolve()):
        parser.error("Choose an output path different from the original portrait.")

    try:
        from PIL import Image
        from rembg import new_session, remove
    except ImportError as error:
        parser.exit(1, f'Install the CPU dependencies with python -m pip install "rembg[cpu]".\n{error}\n')

    try:
        with Image.open(source) as original:
            dimensions = original.size
            color_profile = original.info.get("icc_profile")
            portrait = remove(original, session=new_session("u2net"), alpha_matting=True).convert("RGBA")

        if portrait.size != dimensions:
            raise ValueError(f"Expected {dimensions}, got {portrait.size}.")
        alpha_min, alpha_max = portrait.getchannel("A").getextrema()
        if alpha_min == 255 or alpha_max == 0:
            raise ValueError("Expected both transparent background and visible subject pixels.")

        output.parent.mkdir(parents=True, exist_ok=True)
        save_options = {"icc_profile": color_profile} if color_profile else {}
        portrait.save(output, format="PNG", **save_options)
        print(f"Saved {dimensions[0]} × {dimensions[1]} RGBA PNG to {output}")

        if args.webp:
            with BytesIO() as encoded:
                portrait.save(encoded, format="WEBP", lossless=True, method=6, **save_options)
                if encoded.tell() < output.stat().st_size:
                    webp.write_bytes(encoded.getbuffer())
                    print(f"Saved smaller lossless WebP to {webp}")
                else:
                    webp.unlink(missing_ok=True)
                    print("The PNG is smaller. It will be used on the site.")
    except (OSError, RuntimeError, ValueError) as error:
        parser.exit(1, f"Could not prepare the portrait: {error}\n")


if __name__ == "__main__":
    main()
