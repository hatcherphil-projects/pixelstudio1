// src/components/PixelStudio.tsx
import React, { useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_PALETTE, colLabel, loadImageFromFile, pixelateToGrid } from "../utils/pixelate";
import type { PixelGrid, PaletteColor, PixelateMode, PhotoStyle, PixelArtStyle } from "../utils/pixelate";

const PRESETS = [
  { id: "kids", label: "Kids (40×40)", w: 40, h: 40 },
  { id: "adult", label: "Adult (60×70)", w: 60, h: 70 },
];

function makeBlankGrid(w: number, h: number, bgHex = "#FFFFFF"): PixelGrid {
  return { w, h, bgHex, cells: new Array(w * h).fill(bgHex.toUpperCase()) };
}

function countColors(cells: string[]) {
  const map = new Map<string, number>();
  for (const c of cells) {
    const k = c.toUpperCase();
    map.set(k, (map.get(k) ?? 0) + 1);
  }
  return map;
}

function hexToRgb(hex: string) {
  const h = hex.replace("#", "");
  const n = parseInt(h.length === 3 ? h.split("").map((c) => c + c).join("") : h, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

export default function PixelStudio() {
  const [presetId, setPresetId] = useState<string>("kids");
  const preset = PRESETS.find((p) => p.id === presetId) ?? PRESETS[0];

  const [mode, setMode] = useState<PixelateMode>("photo");
  const [photoStyle, setPhotoStyle] = useState<PhotoStyle>("classic");
  const [pixelArtStyle, setPixelArtStyle] = useState<PixelArtStyle>("edge");
  const [preserveIfSmaller, setPreserveIfSmaller] = useState(true);

  const [grid, setGrid] = useState<PixelGrid>(() => makeBlankGrid(preset.w, preset.h, "#FFFFFF"));

  const [activeHex, setActiveHex] = useState<string>("#000000");
  const [fromHex, setFromHex] = useState<string>("#FFFFFF");
  const [toHex, setToHex] = useState<string>("#000000");

  const [fileName, setFileName] = useState<string>("");
  const [imgEl, setImgEl] = useState<HTMLImageElement | null>(null);

  // painting
  const isDownRef = useRef(false);

  // crosshair hover location
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [hoverY, setHoverY] = useState<number | null>(null);

  const CELL = 18;

  // Palette
  const palette: PaletteColor[] = DEFAULT_PALETTE;

  const paletteByHex = useMemo(() => {
    const m = new Map<string, PaletteColor>();
    for (const p of palette) m.set(p.hex.toUpperCase(), p);
    return m;
  }, [palette]);

  const activeColorName = useMemo(() => {
    return paletteByHex.get(activeHex.toUpperCase())?.name ?? "Custom";
  }, [activeHex, paletteByHex]);

  const hoverCoordLabel = useMemo(() => {
    if (hoverX === null || hoverY === null) return "";
    return `${colLabel(hoverX)}${hoverY + 1}`;
  }, [hoverX, hoverY]);

  // When preset changes, reset grid (and reapply image if one is loaded)
  useEffect(() => {
    setGrid(makeBlankGrid(preset.w, preset.h, "#FFFFFF"));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetId]);

  // Auto re-pixelate when settings change (ONLY if an image exists)
  useEffect(() => {
    if (!imgEl) return;

    const next = pixelateToGrid(imgEl, preset.w, preset.h, DEFAULT_PALETTE, {
      mode,
      photoStyle,
      pixelArtStyle,
      preserveIfSmaller,
    });

    setGrid(next);
  }, [imgEl, preset.w, preset.h, mode, photoStyle, pixelArtStyle, preserveIfSmaller]);

  const colorCounts = useMemo(() => countColors(grid.cells), [grid.cells]);

  const smallButtonStyle: React.CSSProperties = {
    background: "#F2F2F2",
    border: "1px solid #CFCFCF",
    color: "#000", // always black text
    padding: "8px 10px",
    borderRadius: 10,
    fontWeight: 700,
    cursor: "pointer",
  };

  const tabBtnStyle = (active: boolean): React.CSSProperties => ({
    ...smallButtonStyle,
    background: active ? "#EAEAEA" : "#FFFFFF",
  });

  const handleUpload = async (file: File | null) => {
    if (!file) return;
    setFileName(file.name);
    const img = await loadImageFromFile(file);
    setImgEl(img);
  };

  const setCell = (x: number, y: number, hex: string) => {
    const idx = y * grid.w + x;
    setGrid((prev) => {
      const next = { ...prev, cells: [...prev.cells] };
      next.cells[idx] = hex.toUpperCase();
      return next;
    });
  };

  const replaceAll = (a: string, b: string) => {
    const A = a.toUpperCase();
    const B = b.toUpperCase();
    setGrid((prev) => ({
      ...prev,
      cells: prev.cells.map((c) => (c.toUpperCase() === A ? B : c.toUpperCase())),
    }));
  };

  const exportPng = () => {
    // exports grid INCLUDING labels row/col and grid lines
    const cell = 20; // print-friendly
    const w = grid.w + 1;
    const h = grid.h + 1;

    const canvas = document.createElement("canvas");
    canvas.width = w * cell;
    canvas.height = h * cell;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    // background
    ctx.fillStyle = "#FFFFFF";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // draw cells
    for (let gy = 0; gy < h; gy++) {
      for (let gx = 0; gx < w; gx++) {
        const px = gx * cell;
        const py = gy * cell;

        if (gx === 0 && gy === 0) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(px, py, cell, cell);
        } else if (gy === 0 && gx > 0) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = "#000000";
          ctx.font = "bold 12px Arial";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(colLabel(gx - 1), px + cell / 2, py + cell / 2);
        } else if (gx === 0 && gy > 0) {
          ctx.fillStyle = "#FFFFFF";
          ctx.fillRect(px, py, cell, cell);
          ctx.fillStyle = "#000000";
          ctx.font = "bold 12px Arial";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(gy), px + cell / 2, py + cell / 2);
        } else {
          const x = gx - 1;
          const y = gy - 1;
          const hex = grid.cells[y * grid.w + x] ?? "#FFFFFF";
          ctx.fillStyle = hex;
          ctx.fillRect(px, py, cell, cell);
        }

        // grid line
        ctx.strokeStyle = "#000000";
        ctx.lineWidth = 1;
        ctx.strokeRect(px, py, cell, cell);
      }
    }

    const url = canvas.toDataURL("image/png");
    const a = document.createElement("a");
    a.href = url;
    a.download = `pixelstudio-${presetId}.png`;
    a.click();
  };

  return (
    <div style={{ padding: 16, fontFamily: "system-ui, Arial", color: "#000" }}>
      <h2 style={{ margin: 0, marginBottom: 10 }}>PixelStudio</h2>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "360px 1fr",
          gap: 16,
          alignItems: "start",
        }}
      >
        {/* Left panel */}
        <div
          style={{
            border: "1px solid #DDDDDD",
            borderRadius: 14,
            padding: 14,
            background: "#FFFFFF",
          }}
        >
          {/* Upload FIRST */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>1) Upload image</div>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => handleUpload(e.target.files?.[0] ?? null)}
              style={{ width: "100%", color: "#000" }}
            />
            {fileName ? (
              <div style={{ marginTop: 6, fontSize: 12, opacity: 0.8 }}>{fileName}</div>
            ) : (
              <div style={{ marginTop: 6, fontSize: 12, opacity: 0.6 }}>
                or start with a blank grid
              </div>
            )}
          </div>

          {/* Presets */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>2) Grid preset</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPresetId(p.id)}
                  style={tabBtnStyle(p.id === presetId)}
                >
                  {p.label}
                </button>
              ))}
              <button
                onClick={() => {
                  setImgEl(null);
                  setFileName("");
                  setGrid(makeBlankGrid(preset.w, preset.h, "#FFFFFF"));
                }}
                style={smallButtonStyle}
              >
                Blank Grid
              </button>
            </div>
          </div>

          {/* Mode */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>3) Mode</div>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button style={tabBtnStyle(mode === "photo")} onClick={() => setMode("photo")}>
                Photo
              </button>
              <button style={tabBtnStyle(mode === "pixelart")} onClick={() => setMode("pixelart")}>
                Pixel Art
              </button>
            </div>

            {mode === "pixelart" && (
              <div style={{ marginTop: 10 }}>
                <label style={{ display: "flex", alignItems: "center", gap: 8, fontWeight: 700 }}>
                  <input
                    type="checkbox"
                    checked={preserveIfSmaller}
                    onChange={(e) => setPreserveIfSmaller(e.target.checked)}
                  />
                  Preserve if smaller than grid
                </label>
              </div>
            )}
          </div>

          {/* Styles */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>4) Style</div>

            {mode === "photo" ? (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  style={tabBtnStyle(photoStyle === "classic")}
                  onClick={() => setPhotoStyle("classic")}
                >
                  Classic
                </button>
                <button style={tabBtnStyle(photoStyle === "soft")} onClick={() => setPhotoStyle("soft")}>
                  Soft
                </button>
                <button style={tabBtnStyle(photoStyle === "bold")} onClick={() => setPhotoStyle("bold")}>
                  Punchy
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button style={tabBtnStyle(pixelArtStyle === "edge")} onClick={() => setPixelArtStyle("edge")}>
                  Original BG
                </button>
                <button style={tabBtnStyle(pixelArtStyle === "white")} onClick={() => setPixelArtStyle("white")}>
                  White BG
                </button>
                <button style={tabBtnStyle(pixelArtStyle === "teal")} onClick={() => setPixelArtStyle("teal")}>
                  Teal BG
                </button>
              </div>
            )}
          </div>

          {/* Global Color Replace */}
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>5) Replace a color (global)</div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              {/* ✅ no hex codes */}
              <select
                value={fromHex}
                onChange={(e) => setFromHex(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 10,
                  border: "1px solid #CFCFCF",
                  color: "#000",
                }}
              >
                {palette.map((p) => (
                  <option key={p.id} value={p.hex}>
                    {p.name}
                  </option>
                ))}
              </select>

              <select
                value={toHex}
                onChange={(e) => setToHex(e.target.value)}
                style={{
                  padding: 8,
                  borderRadius: 10,
                  border: "1px solid #CFCFCF",
                  color: "#000",
                }}
              >
                {palette.map((p) => (
                  <option key={p.id} value={p.hex}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              onClick={() => replaceAll(fromHex, toHex)}
              style={{ ...smallButtonStyle, width: "100%", marginTop: 8 }}
            >
              Replace All
            </button>
          </div>

          {/* Export */}
          <div>
            <div style={{ fontWeight: 800, marginBottom: 8 }}>6) Export</div>
            <button onClick={exportPng} style={{ ...smallButtonStyle, width: "100%" }}>
              Export PNG
            </button>
          </div>
        </div>

        {/* Grid + Paint */}
        <div>
          <div
            style={{
              border: "1px solid #DDDDDD",
              borderRadius: 14,
              background: "#FFFFFF",
              padding: 10,
            }}
          >
            <div style={{ fontWeight: 800, marginBottom: 8 }}>
              Paint (click / click+drag) • Active color:{" "}
              <span style={{ fontWeight: 900 }}>{activeColorName}</span>
              {hoverCoordLabel ? (
                <span style={{ marginLeft: 12, opacity: 0.75 }}>
                  Pointer: <b>{hoverCoordLabel}</b>
                </span>
              ) : null}
            </div>

            {/* ✅ Paint buttons row: SHOW ALL MARKER COLORS */}
            <div
              style={{
                display: "flex",
                gap: 6,
                overflowX: "auto",
                paddingBottom: 10,
                borderBottom: "1px solid #EEE",
                marginBottom: 10,
              }}
            >
              {palette.map((p) => {
                const hex = p.hex.toUpperCase();
                const n = colorCounts.get(hex) ?? 0;

                return (
                  <button
                    key={p.id}
                    onClick={() => setActiveHex(hex)}
                    title={`${p.name} • ${n} pixels`}
                    style={{
                      width: 38,
                      height: 38,
                      borderRadius: 10,
                      border: activeHex.toUpperCase() === hex ? "2px solid #000" : "1px solid #CCC",
                      background: hex,
                      cursor: "pointer",
                      position: "relative",
                      flex: "0 0 auto",
                      color: "#000",
                    }}
                  >
                    {/* centered pixel count */}
                    <div
                      style={{
                        position: "absolute",
                        inset: 0,
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                        fontWeight: 900,
                        fontSize: 12,
                        color: "#000",
                        background: "rgba(255,255,255,0.78)",
                        borderRadius: 10,
                        margin: 4,
                      }}
                    >
                      {n}
                    </div>
                  </button>
                );
              })}
            </div>

            {/* ✅ Grid wrapper for crosshair overlay */}
            <div
              style={{
                position: "relative",
                width: (grid.w + 1) * CELL,
                maxWidth: "100%",
                overflow: "auto",
              }}
              onPointerLeave={() => {
                setHoverX(null);
                setHoverY(null);
              }}
            >
              {/* ✅ Crosshair overlay lines */}
              {hoverX !== null && hoverY !== null && (
                <>
                  {/* vertical line */}
                  <div
                    style={{
                      position: "absolute",
                      left: (hoverX + 1) * CELL,
                      top: 0,
                      width: 2,
                      height: (grid.h + 1) * CELL,
                      background: "rgba(0,0,0,0.35)",
                      pointerEvents: "none",
                    }}
                  />
                  {/* horizontal line */}
                  <div
                    style={{
                      position: "absolute",
                      left: 0,
                      top: (hoverY + 1) * CELL,
                      height: 2,
                      width: (grid.w + 1) * CELL,
                      background: "rgba(0,0,0,0.35)",
                      pointerEvents: "none",
                    }}
                  />
                </>
              )}

              {/* Grid itself (labels inside gridlines) */}
              <div
                onPointerDown={() => (isDownRef.current = true)}
                onPointerUp={() => (isDownRef.current = false)}
                onPointerLeave={() => (isDownRef.current = false)}
                style={{
                  display: "grid",
                  gridTemplateColumns: `repeat(${grid.w + 1}, ${CELL}px)`,
                  gridTemplateRows: `repeat(${grid.h + 1}, ${CELL}px)`,
                  userSelect: "none",
                  touchAction: "none",
                  border: "1px solid #000",
                  width: (grid.w + 1) * CELL,
                }}
              >
                {Array.from({ length: (grid.w + 1) * (grid.h + 1) }).map((_, i) => {
                  const gx = i % (grid.w + 1);
                  const gy = Math.floor(i / (grid.w + 1));

                  // top-left corner
                  if (gx === 0 && gy === 0) {
                    return (
                      <div
                        key={i}
                        style={{
                          background: "#FFF",
                          border: "1px solid #000",
                        }}
                      />
                    );
                  }

                  // column labels row
                  if (gy === 0 && gx > 0) {
                    return (
                      <div
                        key={i}
                        style={{
                          background: "#FFF",
                          border: "1px solid #000",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 11,
                          fontWeight: 900,
                          color: "#000",
                        }}
                      >
                        {colLabel(gx - 1)}
                      </div>
                    );
                  }

                  // row labels col
                  if (gx === 0 && gy > 0) {
                    return (
                      <div
                        key={i}
                        style={{
                          background: "#FFF",
                          border: "1px solid #000",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontSize: 11,
                          fontWeight: 900,
                          color: "#000",
                        }}
                      >
                        {gy}
                      </div>
                    );
                  }

                  // actual paintable cell
                  const x = gx - 1;
                  const y = gy - 1;
                  const idx = y * grid.w + x;
                  const hex = grid.cells[idx] ?? "#FFFFFF";

                  return (
                    <div
                      key={i}
                      onPointerDown={() => {
                        setCell(x, y, activeHex);
                        setHoverX(x);
                        setHoverY(y);
                      }}
                      onPointerEnter={() => {
                        setHoverX(x);
                        setHoverY(y);
                        if (isDownRef.current) setCell(x, y, activeHex);
                      }}
                      style={{
                        background: hex,
                        border: "1px solid rgba(0,0,0,0.35)",
                        cursor: "crosshair",
                      }}
                    />
                  );
                })}
              </div>
            </div>
          </div>

          <div style={{ marginTop: 10, fontSize: 12, opacity: 0.75 }}>
            Tip: click a color button to paint. Use <b>Replace All</b> to swap colors globally.
          </div>
        </div>
      </div>
    </div>
  );
}
