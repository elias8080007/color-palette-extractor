from __future__ import annotations

import os

from dotenv import load_dotenv
from flask import Flask, jsonify, request
from flask_cors import CORS
from PIL import Image, UnidentifiedImageError

from palette_service import extract_palette


load_dotenv()


app = Flask(__name__)


# Restrict uploaded files to 10 MB.
app.config["MAX_CONTENT_LENGTH"] = (
    10 * 1024 * 1024
)


frontend_origins = os.getenv(
    "FRONTEND_ORIGINS",
    (
        "http://localhost:5173,"
        "http://127.0.0.1:5173"
    )
)

allowed_origins = [
    origin.strip()
    for origin in frontend_origins.split(",")
    if origin.strip()
]


CORS(
    app,
    resources={
        r"/api/*": {
            "origins": allowed_origins
        }
    }
)


def parse_boolean(
    value: str | None
) -> bool:
    """
    Convert a form string into a Boolean.
    """

    return str(value).lower() in {
        "true",
        "1",
        "yes",
        "on"
    }


@app.get("/api/health")
def health_check():
    """
    Verify that the backend is running.
    """

    return jsonify(
        {
            "status": "ok",
            "message": (
                "Color Palette Extractor API "
                "is running."
            )
        }
    )


@app.post("/api/extract")
def extract_colors():
    """
    Receive an image and return its dominant colors.
    """

    image_file = request.files.get(
        "image"
    )

    if image_file is None:
        return jsonify(
            {
                "error": (
                    "No image was included "
                    "in the request."
                )
            }
        ), 400

    if image_file.filename == "":
        return jsonify(
            {
                "error": (
                    "Please select an image file."
                )
            }
        ), 400

    try:
        number_of_colors = int(
            request.form.get(
                "numberOfColors",
                "5"
            )
        )
    except ValueError:
        return jsonify(
            {
                "error": (
                    "The number of colors "
                    "must be an integer."
                )
            }
        ), 400

    if not 2 <= number_of_colors <= 10:
        return jsonify(
            {
                "error": (
                    "Choose between 2 and "
                    "10 dominant colors."
                )
            }
        ), 400

    algorithm = request.form.get(
        "algorithm",
        "kmeans"
    ).strip().lower()

    if algorithm not in {
        "kmeans",
        "median-cut"
    }:
        return jsonify(
            {
                "error": (
                    "Choose K-Means or "
                    "Median Cut."
                )
            }
        ), 400

    ignore_white = parse_boolean(
        request.form.get(
            "ignoreWhite"
        )
    )

    ignore_black = parse_boolean(
        request.form.get(
            "ignoreBlack"
        )
    )

    try:
        image = Image.open(
            image_file.stream
        )

        result = extract_palette(
            image=image,
            number_of_colors=number_of_colors,
            algorithm=algorithm,
            ignore_white=ignore_white,
            ignore_black=ignore_black
        )

        return jsonify(
            result
        )

    except UnidentifiedImageError:
        return jsonify(
            {
                "error": (
                    "The selected file is not "
                    "a valid image."
                )
            }
        ), 400

    except ValueError as error:
        return jsonify(
            {
                "error": str(error)
            }
        ), 400

    except Exception as error:
        app.logger.exception(
            "Palette extraction failed."
        )

        return jsonify(
            {
                "error": (
                    "An unexpected processing "
                    "error occurred."
                )
            }
        ), 500


@app.errorhandler(413)
def uploaded_file_too_large(_error):
    return jsonify(
        {
            "error": (
                "The uploaded image is larger "
                "than 10 MB."
            )
        }
    ), 413


if __name__ == "__main__":
    app.run(
        host="127.0.0.1",
        port=5000,
        debug=True
    )