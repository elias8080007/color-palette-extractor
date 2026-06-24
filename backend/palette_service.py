from __future__ import annotations

import colorsys

import numpy as np
from PIL import Image, ImageOps
from sklearn.cluster import KMeans


def rgb_to_hex(rgb: tuple[int, int, int]) -> str:
    """
    Convert an RGB tuple such as (255, 165, 0)
    into a HEX value such as #FFA500.
    """
    red, green, blue = rgb

    return f"#{red:02X}{green:02X}{blue:02X}"


def rgb_to_hsl(
    rgb: tuple[int, int, int]
) -> dict[str, int]:
    """
    Convert an RGB color into HSL values.
    """
    red, green, blue = [
        value / 255
        for value in rgb
    ]

    hue, lightness, saturation = colorsys.rgb_to_hls(
        red,
        green,
        blue
    )

    return {
        "h": round(hue * 360),
        "s": round(saturation * 100),
        "l": round(lightness * 100)
    }


def preprocess_image(
    image: Image.Image,
    ignore_white: bool = False,
    ignore_black: bool = False,
    maximum_size: int = 400
) -> np.ndarray:
    """
    Prepare an uploaded image for color extraction.

    The function:
    - Corrects image orientation
    - Converts the image to RGB
    - Resizes large images
    - Converts the image into pixels
    - Optionally removes white or black pixels
    """

    image = ImageOps.exif_transpose(image)

    image = image.convert("RGB")

    resized_image = image.copy()

    resized_image.thumbnail(
        (maximum_size, maximum_size)
    )

    image_array = np.asarray(
        resized_image,
        dtype=np.uint8
    )

    pixels = image_array.reshape(-1, 3)

    mask = np.ones(
        len(pixels),
        dtype=bool
    )

    if ignore_white:
        nearly_white = np.all(
            pixels >= 245,
            axis=1
        )

        mask &= ~nearly_white

    if ignore_black:
        nearly_black = np.all(
            pixels <= 15,
            axis=1
        )

        mask &= ~nearly_black

    filtered_pixels = pixels[mask]

    if len(filtered_pixels) == 0:
        raise ValueError(
            "No usable pixels remained after filtering."
        )

    return filtered_pixels


def sample_pixels(
    pixels: np.ndarray,
    maximum_pixels: int,
    random_seed: int = 42
) -> np.ndarray:
    """
    Select a random sample of pixels to improve performance.
    """

    if len(pixels) <= maximum_pixels:
        return pixels

    random_generator = np.random.default_rng(
        random_seed
    )

    selected_indices = random_generator.choice(
        len(pixels),
        size=maximum_pixels,
        replace=False
    )

    return pixels[selected_indices]


def extract_with_kmeans(
    pixels: np.ndarray,
    number_of_colors: int
) -> tuple[np.ndarray, np.ndarray]:
    """
    Extract dominant colors using K-Means clustering.
    """

    unique_colors = np.unique(
        pixels,
        axis=0
    )

    cluster_count = min(
        number_of_colors,
        len(unique_colors)
    )

    if cluster_count < 1:
        raise ValueError(
            "The image does not contain enough colors."
        )

    training_pixels = sample_pixels(
        pixels,
        maximum_pixels=25_000
    )

    model = KMeans(
        n_clusters=cluster_count,
        random_state=42,
        n_init=10
    )

    model.fit(training_pixels)

    labels = model.predict(pixels)

    colors = np.rint(
        model.cluster_centers_
    ).astype(int)

    colors = np.clip(
        colors,
        0,
        255
    )

    counts = np.bincount(
        labels,
        minlength=cluster_count
    )

    percentages = (
        counts / counts.sum()
    ) * 100

    sorting_indices = np.argsort(
        percentages
    )[::-1]

    return (
        colors[sorting_indices],
        percentages[sorting_indices]
    )


def calculate_nearest_color_counts(
    pixels: np.ndarray,
    colors: np.ndarray,
    chunk_size: int = 20_000
) -> np.ndarray:
    """
    Assign each pixel to its nearest representative color.

    Processing is divided into chunks to avoid using
    excessive memory.
    """

    colors_int = colors.astype(
        np.int32
    )

    counts = np.zeros(
        len(colors),
        dtype=np.int64
    )

    for start_index in range(
        0,
        len(pixels),
        chunk_size
    ):
        pixel_chunk = pixels[
            start_index:
            start_index + chunk_size
        ].astype(np.int32)

        differences = (
            pixel_chunk[:, None, :]
            - colors_int[None, :, :]
        )

        squared_distances = np.sum(
            differences * differences,
            axis=2
        )

        nearest_labels = np.argmin(
            squared_distances,
            axis=1
        )

        counts += np.bincount(
            nearest_labels,
            minlength=len(colors)
        )

    return counts


def extract_with_median_cut(
    pixels: np.ndarray,
    number_of_colors: int
) -> tuple[np.ndarray, np.ndarray]:
    """
    Extract dominant colors using Median Cut.
    """

    sampled_pixels = sample_pixels(
        pixels,
        maximum_pixels=40_000
    )

    color_boxes = [
        sampled_pixels
    ]

    while len(color_boxes) < number_of_colors:
        candidate_boxes = []

        for box_index, color_box in enumerate(
            color_boxes
        ):
            if len(color_box) <= 1:
                continue

            channel_ranges = np.ptp(
                color_box.astype(np.int16),
                axis=0
            )

            widest_range = int(
                np.max(channel_ranges)
            )

            if widest_range > 0:
                candidate_boxes.append(
                    (
                        box_index,
                        color_box,
                        widest_range
                    )
                )

        if not candidate_boxes:
            break

        split_box_index, box_to_split, _ = max(
            candidate_boxes,
            key=lambda item: item[2]
        )

        channel_ranges = np.ptp(
            box_to_split.astype(np.int16),
            axis=0
        )

        split_channel = int(
            np.argmax(channel_ranges)
        )

        sorted_indices = np.argsort(
            box_to_split[:, split_channel],
            kind="stable"
        )

        sorted_box = box_to_split[
            sorted_indices
        ]

        middle_index = len(sorted_box) // 2

        first_half = sorted_box[
            :middle_index
        ]

        second_half = sorted_box[
            middle_index:
        ]

        color_boxes.pop(
            split_box_index
        )

        if len(first_half) > 0:
            color_boxes.append(
                first_half
            )

        if len(second_half) > 0:
            color_boxes.append(
                second_half
            )

    representative_colors = []

    for color_box in color_boxes:
        if len(color_box) == 0:
            continue

        average_color = np.mean(
            color_box,
            axis=0
        )

        average_color = np.rint(
            average_color
        ).astype(int)

        representative_colors.append(
            np.clip(
                average_color,
                0,
                255
            )
        )

    if not representative_colors:
        raise ValueError(
            "Median Cut could not extract colors."
        )

    colors = np.array(
        representative_colors,
        dtype=int
    )

    # Remove duplicate representative colors.
    colors = np.unique(
        colors,
        axis=0
    )

    counts = calculate_nearest_color_counts(
        pixels,
        colors
    )

    non_empty_mask = counts > 0

    colors = colors[
        non_empty_mask
    ]

    counts = counts[
        non_empty_mask
    ]

    percentages = (
        counts / counts.sum()
    ) * 100

    sorting_indices = np.argsort(
        percentages
    )[::-1]

    return (
        colors[sorting_indices],
        percentages[sorting_indices]
    )


def format_palette_result(
    colors: np.ndarray,
    percentages: np.ndarray,
    algorithm: str
) -> dict:
    """
    Convert NumPy results into JSON-compatible data.
    """

    result_colors = []

    css_lines = [
        ":root {"
    ]

    for rank, (
        color,
        percentage
    ) in enumerate(
        zip(colors, percentages),
        start=1
    ):
        rgb = tuple(
            int(value)
            for value in color
        )

        hex_value = rgb_to_hex(
            rgb
        )

        hsl = rgb_to_hsl(
            rgb
        )

        result_colors.append(
            {
                "rank": rank,
                "hex": hex_value,
                "rgb": list(rgb),
                "hsl": hsl,
                "percentage": round(
                    float(percentage),
                    2
                )
            }
        )

        css_lines.append(
            f"  --palette-color-{rank}: {hex_value};"
        )

    css_lines.append("}")

    return {
        "algorithm": algorithm,
        "colors": result_colors,
        "cssVariables": "\n".join(
            css_lines
        )
    }


def extract_palette(
    image: Image.Image,
    number_of_colors: int,
    algorithm: str,
    ignore_white: bool,
    ignore_black: bool
) -> dict:
    """
    Main palette extraction function.
    """

    pixels = preprocess_image(
        image=image,
        ignore_white=ignore_white,
        ignore_black=ignore_black
    )

    if algorithm == "kmeans":
        colors, percentages = extract_with_kmeans(
            pixels,
            number_of_colors
        )

        display_name = "K-Means"

    elif algorithm == "median-cut":
        colors, percentages = extract_with_median_cut(
            pixels,
            number_of_colors
        )

        display_name = "Median Cut"

    else:
        raise ValueError(
            "Unsupported extraction algorithm."
        )

    return format_palette_result(
        colors,
        percentages,
        display_name
    )