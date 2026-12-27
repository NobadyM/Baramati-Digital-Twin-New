import {
  formatDataTime,
  getAqiTheme,
  needsBandRim,
  parseCssColorToRgb,
  resolveCssToken,
} from "./aqi";

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "";
  let curY = y;
  for (let i = 0; i < words.length; i += 1) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, curY);
      line = words[i];
      curY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) ctx.fillText(line, x, curY);
  return curY;
}

function mixRgb(rgbA, rgbB, ratioB) {
  const r = Math.round(rgbA[0] * (1 - ratioB) + rgbB[0] * ratioB);
  const g = Math.round(rgbA[1] * (1 - ratioB) + rgbB[1] * ratioB);
  const b = Math.round(rgbA[2] * (1 - ratioB) + rgbB[2] * ratioB);
  return `rgb(${r}, ${g}, ${b})`;
}

function drawOrganicBlob(ctx, cx, cy, baseR, aqi, fill, stroke, hasRim) {
  const isUnavailable = aqi === null || aqi === undefined;
  const severity = isUnavailable ? 0 : Math.min(1, Math.max(0, Number(aqi) / 300));
  const lump = isUnavailable ? 0 : severity * 34;
  const points = 20;
  const coords = [];

  for (let i = 0; i < points; i += 1) {
    const angle = (i / points) * Math.PI * 2;
    const wave =
      Math.sin(angle * 3 + 0.5) * lump * 0.62 +
      Math.cos(angle * 5 - 0.8) * lump * 0.38;
    const r = baseR + wave;
    coords.push([cx + Math.cos(angle) * r, cy + Math.sin(angle) * r]);
  }

  ctx.save();
  ctx.beginPath();
  for (let i = 0; i < points; i += 1) {
    const curr = coords[i];
    const next = coords[(i + 1) % points];
    const midX = (curr[0] + next[0]) / 2;
    const midY = (curr[1] + next[1]) / 2;
    if (i === 0) {
      const prev = coords[points - 1];
      ctx.moveTo((prev[0] + curr[0]) / 2, (prev[1] + curr[1]) / 2);
    }
    ctx.quadraticCurveTo(curr[0], curr[1], midX, midY);
  }
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (hasRim) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 6;
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderStoryCard({
  aqi,
  place = "baramati",
  dataTime,
  status = "unavailable",
  resolvedTheme = "light",
}) {
  if (typeof document !== "undefined" && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const W = 1080;
  const H = 1920;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  const band = getAqiTheme(aqi);
  const hasRim = needsBandRim(band, resolvedTheme);

  const bgColor = resolveCssToken("--bg");
  const surfaceColor = resolveCssToken("--surface");
  const textColor = resolveCssToken("--text");
  const mutedColor = resolveCssToken("--muted");
  const bandColor = resolveCssToken(band.colorVar);
  const onBandColor = resolveCssToken(band.onBandVar);

  // Page background: --bg mixed with 14% of the active band colour
  ctx.fillStyle = mixRgb(parseCssColorToRgb(bgColor), parseCssColorToRgb(bandColor), 0.14);
  ctx.fillRect(0, 0, W, H);

  // Neutral top pill
  ctx.fillStyle = surfaceColor;
  ctx.beginPath();
  ctx.roundRect(84, 110, 500, 92, 46);
  ctx.fill();
  ctx.fillStyle = textColor;
  ctx.font = '800 36px "Anek Latin", system-ui, sans-serif';
  ctx.textBaseline = "middle";
  ctx.fillText(`${place.toLowerCase()} · ${status.toLowerCase()}`, 132, 156);

  // Illustrated blob with exact EPA band fill + optional 2px-scaled rim
  drawOrganicBlob(ctx, W / 2, 650, 260, aqi, bandColor, textColor, hasRim);

  ctx.fillStyle = mutedColor;
  ctx.font = '600 28px "Anek Latin", system-ui, sans-serif';
  ctx.textAlign = "center";
  ctx.fillText("illustration", W / 2, 985);
  ctx.textAlign = "left";

  // Giant AQI number in neutral --text (never band colour for text)
  ctx.fillStyle = textColor;
  ctx.textBaseline = "alphabetic";
  ctx.font = '800 330px "Anek Latin", system-ui, sans-serif';
  ctx.fillText(aqi === null || aqi === undefined ? "—" : String(Math.round(aqi)), 84, 1290);

  // Category pill with exact band fill + safe ink + optional rim
  ctx.font = '800 54px "Anek Latin", system-ui, sans-serif';
  const catText = band.label;
  const catWidth = Math.min(W - 168, ctx.measureText(catText).width + 76);
  const pillY = 1325;
  const pillH = 96;
  ctx.fillStyle = bandColor;
  ctx.beginPath();
  ctx.roundRect(84, pillY, catWidth, pillH, 48);
  ctx.fill();
  if (hasRim) {
    ctx.strokeStyle = textColor;
    ctx.lineWidth = 5;
    ctx.stroke();
  }
  ctx.fillStyle = onBandColor;
  ctx.textBaseline = "middle";
  ctx.fillText(catText, 122, pillY + pillH / 2 + 2, W - 244);

  // Plain EPA advice in --text
  ctx.fillStyle = textColor;
  ctx.textBaseline = "alphabetic";
  ctx.font = '600 42px "Anek Latin", system-ui, sans-serif';
  wrapText(ctx, band.advice, 84, 1500, W - 168, 56);

  // Honest footer credit in --muted
  ctx.fillStyle = mutedColor;
  ctx.font = '700 32px "Anek Latin", system-ui, sans-serif';
  ctx.fillText("modelled US AQI · ~45 km grid", 84, 1740);
  ctx.fillText(`${formatDataTime(dataTime)} · open-meteo & cams`, 84, 1792);

  return new Promise((resolve) => {
    canvas.toBlob((blob) => {
      resolve({
        blob,
        dataUrl: canvas.toDataURL("image/png"),
      });
    }, "image/png");
  });
}
