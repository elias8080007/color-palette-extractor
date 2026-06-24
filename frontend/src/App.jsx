import {
  useEffect,
  useState
} from "react";

import "./App.css";


const API_URL =
  import.meta.env.VITE_API_URL
  || "http://127.0.0.1:5000";


const algorithmInformation = {
  kmeans: {
    name: "K-Means",
    description:
      "Groups similar RGB pixels around calculated cluster centers.",
    badge: "Machine Learning"
  },

  "median-cut": {
    name: "Median Cut",
    description:
      "Recursively divides the image color space into representative groups.",
    badge: "Color Quantization"
  }
};


function readableTextColor(rgb) {
  const [red, green, blue] = rgb;

  const brightness =
    0.299 * red
    + 0.587 * green
    + 0.114 * blue;

  return brightness > 155
    ? "#111827"
    : "#ffffff";
}


function downloadTextFile(
  content,
  filename,
  type
) {
  const blob = new Blob(
    [content],
    { type }
  );

  const url = URL.createObjectURL(
    blob
  );

  const link = document.createElement(
    "a"
  );

  link.href = url;
  link.download = filename;

  document.body.appendChild(link);

  link.click();
  link.remove();

  URL.revokeObjectURL(url);
}


function App() {
  const [imageFile, setImageFile] =
    useState(null);

  const [imagePreview, setImagePreview] =
    useState("");

  const [numberOfColors, setNumberOfColors] =
    useState(5);

  const [algorithm, setAlgorithm] =
    useState("kmeans");

  const [ignoreWhite, setIgnoreWhite] =
    useState(false);

  const [ignoreBlack, setIgnoreBlack] =
    useState(false);

  const [paletteResult, setPaletteResult] =
    useState(null);

  const [loading, setLoading] =
    useState(false);

  const [error, setError] =
    useState("");

  const [dragActive, setDragActive] =
    useState(false);

  const [copiedColor, setCopiedColor] =
    useState("");


  useEffect(() => {
    return () => {
      if (imagePreview) {
        URL.revokeObjectURL(
          imagePreview
        );
      }
    };
  }, [imagePreview]);


  function acceptImage(file) {
    setError("");
    setPaletteResult(null);

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      setError(
        "Please select a valid image file."
      );

      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError(
        "The image must be smaller than 10 MB."
      );

      return;
    }

    setImageFile(file);

    setImagePreview(
      URL.createObjectURL(file)
    );
  }


  function handleImageChange(event) {
    acceptImage(
      event.target.files?.[0]
    );
  }


  function handleDrop(event) {
    event.preventDefault();

    setDragActive(false);

    acceptImage(
      event.dataTransfer.files?.[0]
    );
  }


  async function extractColors(event) {
    event.preventDefault();

    if (!imageFile) {
      setError(
        "Upload an image before extracting colors."
      );

      return;
    }

    setLoading(true);
    setError("");
    setPaletteResult(null);

    const formData = new FormData();

    formData.append(
      "image",
      imageFile
    );

    formData.append(
      "numberOfColors",
      String(numberOfColors)
    );

    formData.append(
      "algorithm",
      algorithm
    );

    formData.append(
      "ignoreWhite",
      String(ignoreWhite)
    );

    formData.append(
      "ignoreBlack",
      String(ignoreBlack)
    );

    try {
      const response = await fetch(
        `${API_URL}/api/extract`,
        {
          method: "POST",
          body: formData
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error
          || "Palette extraction failed."
        );
      }

      setPaletteResult(data);
    } catch (requestError) {
      setError(
        requestError.message
        || "Could not connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  }


  async function copyColor(hexValue) {
    try {
      await navigator.clipboard.writeText(
        hexValue
      );

      setCopiedColor(hexValue);

      window.setTimeout(
        () => setCopiedColor(""),
        1300
      );
    } catch {
      setError(
        "The browser could not copy the color."
      );
    }
  }


  function downloadCSS() {
    if (!paletteResult) {
      return;
    }

    downloadTextFile(
      paletteResult.cssVariables,
      "color-palette.css",
      "text/css"
    );
  }


  function downloadJSON() {
    if (!paletteResult) {
      return;
    }

    const content = JSON.stringify(
      paletteResult,
      null,
      2
    );

    downloadTextFile(
      content,
      "color-palette.json",
      "application/json"
    );
  }


  function downloadPalettePNG() {
    if (!paletteResult) {
      return;
    }

    const colors =
      paletteResult.colors;

    const swatchWidth = 230;
    const canvasHeight = 300;

    const canvas =
      document.createElement("canvas");

    canvas.width =
      swatchWidth * colors.length;

    canvas.height =
      canvasHeight;

    const context =
      canvas.getContext("2d");

    colors.forEach(
      (color, index) => {
        const x =
          index * swatchWidth;

        context.fillStyle =
          color.hex;

        context.fillRect(
          x,
          0,
          swatchWidth,
          canvasHeight
        );

        context.fillStyle =
          readableTextColor(
            color.rgb
          );

        context.font =
          "700 27px Arial";

        context.fillText(
          color.hex,
          x + 20,
          215
        );

        context.font =
          "500 20px Arial";

        context.fillText(
          `${color.percentage.toFixed(1)}%`,
          x + 20,
          252
        );
      }
    );

    canvas.toBlob(
      (blob) => {
        if (!blob) {
          return;
        }

        const url =
          URL.createObjectURL(blob);

        const link =
          document.createElement("a");

        link.href = url;
        link.download =
          "color-palette.png";

        link.click();

        URL.revokeObjectURL(url);
      },
      "image/png"
    );
  }


  const selectedAlgorithm =
    algorithmInformation[algorithm];


  return (
    <div className="application-shell">
      <header className="hero">
        <div className="hero-icon">
          🎨
        </div>

        <div>
          <p className="eyebrow">
            IMAGE INTELLIGENCE
          </p>

          <h1>
            Color Palette Extractor
          </h1>

          <p className="hero-description">
            Discover an image&apos;s dominant
            colors using K-Means clustering or
            Median Cut color quantization.
          </p>
        </div>
      </header>

      <main>
        <form
          className="workspace"
          onSubmit={extractColors}
        >
          <section className="panel upload-panel">
            <div className="section-heading">
              <span className="step-number">
                1
              </span>

              <div>
                <h2>Upload your image</h2>

                <p>
                  PNG, JPG or WebP up to 10 MB
                </p>
              </div>
            </div>

            <label
              className={
                dragActive
                  ? "drop-zone drag-active"
                  : "drop-zone"
              }
              onDragEnter={(event) => {
                event.preventDefault();
                setDragActive(true);
              }}
              onDragOver={(event) => {
                event.preventDefault();
              }}
              onDragLeave={() => {
                setDragActive(false);
              }}
              onDrop={handleDrop}
            >
              <input
                type="file"
                accept="image/*"
                onChange={handleImageChange}
              />

              {imagePreview ? (
                <img
                  src={imagePreview}
                  alt="Uploaded preview"
                  className="image-preview"
                />
              ) : (
                <div className="upload-placeholder">
                  <span className="upload-icon">
                    ⇧
                  </span>

                  <strong>
                    Drop an image here
                  </strong>

                  <span>
                    or click to browse
                  </span>
                </div>
              )}

              {imageFile && (
                <div className="file-information">
                  <strong>
                    {imageFile.name}
                  </strong>

                  <span>
                    {(
                      imageFile.size
                      / 1024
                      / 1024
                    ).toFixed(2)} MB
                  </span>
                </div>
              )}
            </label>
          </section>

          <section className="panel settings-panel">
            <div className="section-heading">
              <span className="step-number purple">
                2
              </span>

              <div>
                <h2>Configure extraction</h2>

                <p>
                  Choose the algorithm and
                  processing options
                </p>
              </div>
            </div>

            <div className="control-group">
              <div className="control-label">
                <label htmlFor="color-count">
                  Dominant colors
                </label>

                <output>
                  {numberOfColors}
                </output>
              </div>

              <input
                id="color-count"
                type="range"
                min="2"
                max="10"
                value={numberOfColors}
                onChange={(event) => {
                  setNumberOfColors(
                    Number(
                      event.target.value
                    )
                  );
                }}
              />

              <div className="range-labels">
                <span>2</span>
                <span>10</span>
              </div>
            </div>

            <div className="control-group">
              <span className="group-title">
                Extraction algorithm
              </span>

              <div className="algorithm-grid">
                {Object.entries(
                  algorithmInformation
                ).map(
                  ([
                    algorithmValue,
                    information
                  ]) => (
                    <button
                      type="button"
                      key={algorithmValue}
                      className={
                        algorithm ===
                        algorithmValue
                          ? "algorithm-option selected"
                          : "algorithm-option"
                      }
                      onClick={() => {
                        setAlgorithm(
                          algorithmValue
                        );
                      }}
                    >
                      <span className="algorithm-radio">
                        {algorithm ===
                        algorithmValue
                          ? "●"
                          : "○"}
                      </span>

                      <span>
                        <strong>
                          {information.name}
                        </strong>

                        <small>
                          {information.badge}
                        </small>
                      </span>
                    </button>
                  )
                )}
              </div>

              <p className="algorithm-description">
                {selectedAlgorithm.description}
              </p>
            </div>

            <div className="filter-options">
              <label className="checkbox-option">
                <input
                  type="checkbox"
                  checked={ignoreWhite}
                  onChange={(event) => {
                    setIgnoreWhite(
                      event.target.checked
                    );
                  }}
                />

                <span>
                  <strong>
                    Ignore white background
                  </strong>

                  <small>
                    Remove nearly white pixels
                  </small>
                </span>
              </label>

              <label className="checkbox-option">
                <input
                  type="checkbox"
                  checked={ignoreBlack}
                  onChange={(event) => {
                    setIgnoreBlack(
                      event.target.checked
                    );
                  }}
                />

                <span>
                  <strong>
                    Ignore black background
                  </strong>

                  <small>
                    Remove nearly black pixels
                  </small>
                </span>
              </label>
            </div>

            <button
              type="submit"
              className="extract-button"
              disabled={loading}
            >
              {loading
                ? "Analyzing image..."
                : "Extract Color Palette"}
            </button>
          </section>
        </form>

        {error && (
          <div className="error-message">
            <span>!</span>

            <p>{error}</p>
          </div>
        )}

        {loading && (
          <section className="loading-panel">
            <div className="spinner" />

            <h2>
              Analyzing image colors
            </h2>

            <p>
              The backend is grouping and
              evaluating the image pixels.
            </p>
          </section>
        )}

        {paletteResult && !loading && (
          <section className="results">
            <div className="results-heading">
              <div>
                <p className="eyebrow">
                  EXTRACTION COMPLETE
                </p>

                <h2>
                  Your generated palette
                </h2>

                <p>
                  Extracted with{" "}
                  <strong>
                    {paletteResult.algorithm}
                  </strong>
                </p>
              </div>

              <div className="download-buttons">
                <button
                  type="button"
                  onClick={downloadPalettePNG}
                >
                  Download PNG
                </button>

                <button
                  type="button"
                  onClick={downloadCSS}
                >
                  Download CSS
                </button>

                <button
                  type="button"
                  onClick={downloadJSON}
                >
                  Download JSON
                </button>
              </div>
            </div>

            <div className="palette-strip">
              {paletteResult.colors.map(
                (color) => (
                  <div
                    key={color.rank}
                    className="palette-strip-color"
                    style={{
                      backgroundColor:
                        color.hex,
                      color:
                        readableTextColor(
                          color.rgb
                        )
                    }}
                  >
                    <strong>
                      {color.hex}
                    </strong>

                    <span>
                      {color.percentage.toFixed(
                        1
                      )}%
                    </span>
                  </div>
                )
              )}
            </div>

            <div className="color-card-grid">
              {paletteResult.colors.map(
                (color) => (
                  <article
                    className="color-card"
                    key={color.rank}
                  >
                    <div
                      className="color-preview"
                      style={{
                        backgroundColor:
                          color.hex,
                        color:
                          readableTextColor(
                            color.rgb
                          )
                      }}
                    >
                      <span>
                        Color {color.rank}
                      </span>

                      <strong>
                        {color.percentage.toFixed(
                          1
                        )}%
                      </strong>
                    </div>

                    <div className="color-details">
                      <div className="hex-row">
                        <strong>
                          {color.hex}
                        </strong>

                        <button
                          type="button"
                          onClick={() => {
                            copyColor(
                              color.hex
                            );
                          }}
                        >
                          {copiedColor ===
                          color.hex
                            ? "Copied"
                            : "Copy"}
                        </button>
                      </div>

                      <dl>
                        <div>
                          <dt>RGB</dt>

                          <dd>
                            {color.rgb.join(
                              ", "
                            )}
                          </dd>
                        </div>

                        <div>
                          <dt>HSL</dt>

                          <dd>
                            {color.hsl.h}°,{" "}
                            {color.hsl.s}%,{" "}
                            {color.hsl.l}%
                          </dd>
                        </div>

                        <div>
                          <dt>Image share</dt>

                          <dd>
                            {color.percentage.toFixed(
                              2
                            )}%
                          </dd>
                        </div>
                      </dl>
                    </div>
                  </article>
                )
              )}
            </div>

            <div className="css-section">
              <div>
                <p className="eyebrow">
                  DEVELOPER EXPORT
                </p>

                <h3>Generated CSS variables</h3>
              </div>

              <pre>
                <code>
                  {paletteResult.cssVariables}
                </code>
              </pre>

              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(
                    paletteResult.cssVariables
                  );
                }}
              >
                Copy CSS variables
              </button>
            </div>
          </section>
        )}
      </main>

      <footer>
        Built with React, Flask, Pillow,
        NumPy and scikit-learn.
      </footer>
    </div>
  );
}


export default App;
